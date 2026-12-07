-- Annai Fish World · Delivery functions
-- Serviceability, capacity resolution, and slot generation.
--
-- No map provider is involved. Serviceability is pure PostGIS over an admin-drawn
-- polygon or a radius around a point, so it works identically offline and in CI.

-- ---------------------------------------------------------------------------
-- Serviceability
-- ---------------------------------------------------------------------------

create or replace function public.resolve_delivery_zone(
  p_lat double precision,
  p_lng double precision
)
returns public.delivery_zones
language sql
stable
set search_path = pg_catalog, public, extensions
as $$
  select z.*
  from public.delivery_zones z
  where z.is_active
    and (
      case
        when z.boundary is not null then
          st_covers(
            z.boundary,
            st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography
          )
        when z.center is not null and z.radius_m is not null then
          st_dwithin(
            z.center,
            st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
            z.radius_m
          )
        else false
      end
    )
  -- A drawn polygon wins over a radius fallback, then lowest sort_order.
  order by (z.boundary is null), z.sort_order, z.name
  limit 1;
$$;

comment on function public.resolve_delivery_zone(double precision, double precision) is
  'Returns the serviceable zone covering a lat/lng, or no row. Note argument order: lat, lng.';

grant execute on function public.resolve_delivery_zone(double precision, double precision)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Capacity
-- ---------------------------------------------------------------------------

-- Total orders the rider pool can carry in any one slot on this date.
-- Store-wide on purpose: zones draw from this shared pool, they do not each own
-- a private share of it.
-- SECURITY DEFINER: reads the admin-only rider tables to answer a question customers
-- legitimately need (is this slot bookable). Returns a single number, no rider detail.
create or replace function public.rider_capacity_for_date(p_date date)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(
    sum(coalesce(ra.slot_order_capacity, dp.slot_order_capacity)),
    0
  )::integer
  from public.delivery_personnel dp
  left join public.rider_availability ra
    on ra.rider_profile_id = dp.profile_id
   and ra.available_date = p_date
  where dp.is_active
    -- No roster row means available by default.
    and coalesce(ra.is_available, true);
$$;

grant execute on function public.rider_capacity_for_date(date) to anon, authenticated;

-- The binding constraint of: the slot's own capacity, the rider pool, and what
-- the shop can physically prepare.
create or replace function public.effective_slot_capacity(p_slot_id uuid)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select least(
    s.capacity_orders,
    public.rider_capacity_for_date(s.slot_date),
    sp.prep_capacity_per_slot
  )
  from public.delivery_slots s
  cross join public.store_profile sp
  where s.id = p_slot_id;
$$;

grant execute on function public.effective_slot_capacity(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Store calendar
-- ---------------------------------------------------------------------------

create or replace function public.is_store_open_on(p_date date)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    not exists (select 1 from public.store_closures c where c.closure_date = p_date)
    and coalesce(
      (
        select not h.is_closed
        from public.store_hours h
        where h.day_of_week = extract(dow from p_date)::smallint
      ),
      true
    );
$$;

grant execute on function public.is_store_open_on(date) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Slot generation
--
-- Slots are materialised on demand from templates. Idempotent, so it is safe to
-- call on every availability read — no background job needed.
-- ---------------------------------------------------------------------------

create or replace function public.ensure_slots_for_range(
  p_from date,
  p_to date
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_created integer := 0;
  v_date date;
begin
  if p_to < p_from then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;

  -- Bounded: callers are capped to a short horizon by advance_booking_days.
  if p_to - p_from > 60 then
    raise exception 'Date range too wide (max 60 days)' using errcode = '22023';
  end if;

  v_date := p_from;
  while v_date <= p_to loop
    if public.is_store_open_on(v_date) then
      with inserted as (
        insert into public.delivery_slots (
          template_id, slot_date, start_time, end_time,
          capacity_orders, cutoff_minutes_before_start
        )
        select
          t.id, v_date, t.start_time, t.end_time,
          t.capacity_orders, t.cutoff_minutes_before_start
        from public.delivery_slot_templates t
        where t.is_active
          and extract(dow from v_date)::smallint = any (t.days_of_week)
          and v_date <= public.business_today() + t.advance_booking_days
        on conflict (slot_date, start_time, end_time) do nothing
        returning 1
      )
      select v_created + count(*) into v_created from inserted;
    end if;

    v_date := v_date + 1;
  end loop;

  return v_created;
end;
$$;

revoke all on function public.ensure_slots_for_range(date, date) from public;
grant execute on function public.ensure_slots_for_range(date, date) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin: safely override a future slot's capacity
-- ---------------------------------------------------------------------------

create or replace function public.set_slot_capacity(
  p_slot_id uuid,
  p_capacity integer
)
returns public.delivery_slots
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_slot public.delivery_slots;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may change slot capacity' using errcode = '42501';
  end if;

  if p_capacity is null or p_capacity <= 0 then
    raise exception 'Capacity must be positive' using errcode = '22023';
  end if;

  select * into v_slot
  from public.delivery_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Slot % not found', p_slot_id using errcode = 'P0002';
  end if;

  -- Reducing below what is already committed would strand live reservations
  -- and confirmed orders.
  if p_capacity < v_slot.reserved_count + v_slot.booked_count then
    raise exception
      'Capacity % is below the % already committed (% reserved, % booked)',
      p_capacity,
      v_slot.reserved_count + v_slot.booked_count,
      v_slot.reserved_count,
      v_slot.booked_count
      using errcode = '23514';
  end if;

  update public.delivery_slots
     set capacity_orders = p_capacity
   where id = p_slot_id
  returning * into v_slot;

  return v_slot;
end;
$$;

revoke all on function public.set_slot_capacity(uuid, integer) from public, anon;
grant execute on function public.set_slot_capacity(uuid, integer) to authenticated;

-- Block or unblock a specific slot.
create or replace function public.set_slot_blocked(
  p_slot_id uuid,
  p_blocked boolean,
  p_reason text default null
)
returns public.delivery_slots
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_slot public.delivery_slots;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may block slots' using errcode = '42501';
  end if;

  select * into v_slot
  from public.delivery_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Slot % not found', p_slot_id using errcode = 'P0002';
  end if;

  -- Blocking stops NEW bookings. Existing orders stand and must be handled
  -- explicitly rather than silently dropped.
  update public.delivery_slots
     set is_blocked = p_blocked,
         block_reason = case when p_blocked then p_reason else null end
   where id = p_slot_id
  returning * into v_slot;

  perform public.log_audit_event(
    case when p_blocked then 'slot_blocked' else 'slot_unblocked' end,
    'delivery_slots', p_slot_id::text,
    null,
    jsonb_build_object('reason', p_reason, 'booked_count', v_slot.booked_count)
  );

  return v_slot;
end;
$$;

revoke all on function public.set_slot_blocked(uuid, boolean, text) from public, anon;
grant execute on function public.set_slot_blocked(uuid, boolean, text) to authenticated;
