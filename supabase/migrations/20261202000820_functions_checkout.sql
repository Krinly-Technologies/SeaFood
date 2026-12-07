-- Annai Fish World · Checkout engine
--
-- LOCK ORDER — every function here and in functions_inventory obeys it:
--   1. pg_try_advisory_xact_lock for the expiry sweep (skipped if already held)
--   2. checkout_reservations   (ascending id)
--   3. delivery_slots
--   4. product_stock           (ascending product_id)
--   5. inventory_batches       (ascending received_at)
--
-- Only one expiry sweep can run per transaction window (advisory lock), and every
-- path takes slots before stock, so no two transactions can form a lock cycle.
--
-- Expiry is lazy: it runs at the start of availability reads and reservations.
-- Correctness therefore never depends on a cron job or a background worker.

-- ---------------------------------------------------------------------------
-- Release / expire
-- ---------------------------------------------------------------------------

create or replace function public.release_reservation_internal(
  p_reservation_id uuid,
  p_status public.reservation_status
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_res public.checkout_reservations;
  v_item record;
begin
  select * into v_res
  from public.checkout_reservations
  where id = p_reservation_id
  for update;

  if not found then
    return false;
  end if;

  -- Idempotent: a reservation that is already confirmed, released or expired is
  -- left exactly as it is. This is what makes retries and double-cancels safe.
  if v_res.status <> 'active' then
    return false;
  end if;

  -- Slot before stock.
  update public.delivery_slots
     set reserved_count = greatest(0, reserved_count - 1)
   where id = v_res.slot_id;

  for v_item in
    select product_id, reserved_g
    from public.checkout_reservation_items
    where reservation_id = p_reservation_id
    order by product_id
  loop
    update public.product_stock
       set available_g = available_g + v_item.reserved_g,
           reserved_g = greatest(0, reserved_g - v_item.reserved_g),
           updated_at = now()
     where product_id = v_item.product_id;

    insert into public.stock_movements
      (product_id, movement_type, qty_g, reference_type, reference_id, note)
    values
      (v_item.product_id, 'reservation_release', v_item.reserved_g,
       'checkout_reservation', p_reservation_id, p_status::text);
  end loop;

  update public.checkout_reservations
     set status = p_status,
         released_at = now()
   where id = p_reservation_id;

  return true;
end;
$$;

revoke all on function public.release_reservation_internal(uuid, public.reservation_status)
  from public, anon, authenticated;

-- Lazy sweep. Bounded work per call, single-flighted by advisory lock.
create or replace function public.expire_stale_reservations(p_limit integer default 200)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  -- If another transaction is already sweeping, skip. Guarantees at most one
  -- sweeper, which is what keeps the lock graph acyclic.
  if not pg_try_advisory_xact_lock(hashtext('afw:expire_reservations')) then
    return 0;
  end if;

  for v_id in
    select id
    from public.checkout_reservations
    where status = 'active'
      and expires_at <= now()
    order by id
    limit greatest(1, least(p_limit, 500))
    for update skip locked
  loop
    if public.release_reservation_internal(v_id, 'expired') then
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.expire_stale_reservations(integer) from public;
grant execute on function public.expire_stale_reservations(integer) to anon, authenticated;

-- Customer- or admin-initiated cancel of a live checkout.
create or replace function public.release_reservation(p_reservation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_owner uuid;
begin
  select customer_profile_id into v_owner
  from public.checkout_reservations
  where id = p_reservation_id;

  if not found then
    -- Do not disclose whether an id exists.
    return false;
  end if;

  -- IDOR guard: only the owner or an admin may release.
  if not (public.is_admin() or (v_owner is not null and v_owner = auth.uid())) then
    raise exception 'Not authorised to release this reservation' using errcode = '42501';
  end if;

  return public.release_reservation_internal(p_reservation_id, 'released');
end;
$$;

revoke all on function public.release_reservation(uuid) from public, anon;
grant execute on function public.release_reservation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Slot availability
-- ---------------------------------------------------------------------------

create or replace function public.available_delivery_slots(
  p_zone_id uuid default null,
  p_days integer default null
)
returns table (
  slot_id uuid,
  slot_date date,
  start_time time,
  end_time time,
  capacity integer,
  committed integer,
  remaining integer,
  is_bookable boolean,
  unavailable_reason text
)
language plpgsql
-- VOLATILE: materialises slots and sweeps expired reservations before reading.
-- SECURITY DEFINER: counts live holds and confirmed orders, both of which are
-- RLS-restricted. Only aggregate counts leave the function.
security definer
set search_path = pg_catalog, public
as $$
declare
  v_today date := public.business_today();
  v_horizon integer;
  v_prep_lead integer;
begin
  select coalesce(max(t.advance_booking_days), 3)
    into v_horizon
  from public.delivery_slot_templates t
  where t.is_active;

  v_horizon := least(coalesce(p_days, v_horizon), 60);

  select prep_lead_minutes into v_prep_lead from public.store_profile where id;
  v_prep_lead := coalesce(v_prep_lead, 0);

  perform public.ensure_slots_for_range(v_today, v_today + v_horizon);
  perform public.expire_stale_reservations();

  return query
  with slot_base as (
    select
      s.id,
      s.slot_date,
      s.start_time,
      s.end_time,
      s.is_blocked,
      s.block_reason,
      s.reserved_count + s.booked_count as committed,
      public.effective_slot_capacity(s.id) as capacity,
      public.business_instant(s.slot_date, s.start_time) as starts_at,
      s.cutoff_minutes_before_start
    from public.delivery_slots s
    where s.slot_date between v_today and v_today + v_horizon
  ),
  zone_usage as (
    -- A zone's own ceiling counts only that zone's live holds and confirmed orders.
    select
      sb.id as slot_id,
      (
        select count(*)
        from public.checkout_reservations r
        where r.slot_id = sb.id
          and r.status = 'active'
          and r.zone_id = p_zone_id
      )
      + (
        select count(*)
        from public.orders o
        where o.slot_id = sb.id
          and o.zone_id = p_zone_id
          and o.status <> 'cancelled'
      ) as zone_committed
    from slot_base sb
    where p_zone_id is not null
  )
  select
    sb.id,
    sb.slot_date,
    sb.start_time,
    sb.end_time,
    sb.capacity,
    sb.committed::integer,
    greatest(0, sb.capacity - sb.committed)::integer,
    (
      not sb.is_blocked
      and public.is_store_open_on(sb.slot_date)
      and now() < sb.starts_at - make_interval(mins => sb.cutoff_minutes_before_start)
      and now() < sb.starts_at - make_interval(mins => v_prep_lead)
      and sb.capacity > sb.committed
      and (
        p_zone_id is null
        or z.max_orders_per_slot is null
        or coalesce(zu.zone_committed, 0) < z.max_orders_per_slot
      )
    ),
    case
      when sb.is_blocked then coalesce(sb.block_reason, 'Slot blocked')
      when not public.is_store_open_on(sb.slot_date) then 'Store closed'
      when now() >= sb.starts_at - make_interval(mins => sb.cutoff_minutes_before_start)
        then 'Booking closed'
      when now() >= sb.starts_at - make_interval(mins => v_prep_lead)
        then 'Not enough preparation time'
      when sb.capacity <= sb.committed then 'Fully booked'
      when p_zone_id is not null
        and z.max_orders_per_slot is not null
        and coalesce(zu.zone_committed, 0) >= z.max_orders_per_slot
        then 'Fully booked for this area'
      else null
    end
  from slot_base sb
  left join zone_usage zu on zu.slot_id = sb.id
  left join public.delivery_zones z on z.id = p_zone_id
  order by sb.slot_date, sb.start_time;
end;
$$;

grant execute on function public.available_delivery_slots(uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reserve
--
-- Holds inventory grams AND one slot seat atomically. Prices are read from the
-- database — a client-supplied price is never trusted.
-- ---------------------------------------------------------------------------

create or replace function public.reserve_checkout(
  p_idempotency_key text,
  p_slot_id uuid,
  p_zone_id uuid,
  p_items jsonb,
  p_ttl_seconds integer default 900
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_res public.checkout_reservations;
  v_slot public.delivery_slots;
  v_zone public.delivery_zones;
  v_stock public.product_stock;
  v_item record;
  v_capacity integer;
  v_zone_committed integer;
  v_prep_lead integer;
  v_starts_at timestamptz;
  v_subtotal integer := 0;
  v_need integer;
  v_requested integer;
  v_resolved integer;
  v_actor uuid := auth.uid();
  v_ttl integer := greatest(60, least(coalesce(p_ttl_seconds, 900), 3600));
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'A valid idempotency key is required' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty' using errcode = '22023';
  end if;

  if jsonb_array_length(p_items) > 50 then
    raise exception 'Too many lines in one order' using errcode = '22023';
  end if;

  -- Idempotent replay: a retried request returns the original hold rather than
  -- taking a second one.
  select * into v_res
  from public.checkout_reservations
  where idempotency_key = p_idempotency_key;

  if found then
    if v_res.status = 'active' and v_res.expires_at > now() then
      return jsonb_build_object(
        'reservation_id', v_res.id,
        'status', v_res.status,
        'expires_at', v_res.expires_at,
        'subtotal_paise', v_res.subtotal_paise,
        'delivery_fee_paise', v_res.delivery_fee_paise,
        'total_paise', v_res.total_paise,
        'replayed', true
      );
    end if;

    if v_res.status = 'confirmed' then
      return jsonb_build_object(
        'reservation_id', v_res.id,
        'status', v_res.status,
        'order_id', v_res.order_id,
        'replayed', true
      );
    end if;

    raise exception 'This checkout has already expired — please start again'
      using errcode = '22023';
  end if;

  perform public.expire_stale_reservations();

  -- Rate limit. Without this, one account could hold the whole day's stock by
  -- opening checkouts it never completes. Signed-in users only; anonymous
  -- checkout does not exist in Phase 1.
  if v_actor is not null then
    if (
      select count(*)
      from public.checkout_reservations
      where customer_profile_id = v_actor
        and status = 'active'
        and expires_at > now()
    ) >= 3 then
      raise exception 'You already have checkouts in progress — finish or cancel one first'
        using errcode = '54000';
    end if;
  end if;

  select * into v_zone
  from public.delivery_zones
  where id = p_zone_id and is_active;

  if not found then
    raise exception 'We do not deliver to this area' using errcode = '22023';
  end if;

  -- Slot lock (level 3) before any stock lock (level 4).
  select * into v_slot
  from public.delivery_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Delivery slot not found' using errcode = 'P0002';
  end if;

  if v_slot.is_blocked then
    raise exception 'This slot is unavailable: %',
      coalesce(v_slot.block_reason, 'blocked')
      using errcode = '22023';
  end if;

  if not public.is_store_open_on(v_slot.slot_date) then
    raise exception 'The store is closed on %', v_slot.slot_date using errcode = '22023';
  end if;

  select prep_lead_minutes into v_prep_lead from public.store_profile where id;
  v_prep_lead := coalesce(v_prep_lead, 0);
  v_starts_at := public.business_instant(v_slot.slot_date, v_slot.start_time);

  if now() >= v_starts_at - make_interval(mins => v_slot.cutoff_minutes_before_start) then
    raise exception 'Booking for this slot has closed' using errcode = '22023';
  end if;

  if now() >= v_starts_at - make_interval(mins => v_prep_lead) then
    raise exception 'Not enough preparation time before this slot' using errcode = '22023';
  end if;

  v_capacity := public.effective_slot_capacity(p_slot_id);

  -- Holding the slot row lock makes this check authoritative against concurrency.
  if v_slot.reserved_count + v_slot.booked_count >= v_capacity then
    raise exception 'This delivery slot is fully booked' using errcode = '23514';
  end if;

  if v_zone.max_orders_per_slot is not null then
    select
      (
        select count(*)
        from public.checkout_reservations r
        where r.slot_id = p_slot_id and r.status = 'active' and r.zone_id = p_zone_id
      )
      + (
        select count(*)
        from public.orders o
        where o.slot_id = p_slot_id and o.zone_id = p_zone_id and o.status <> 'cancelled'
      )
      into v_zone_committed;

    if v_zone_committed >= v_zone.max_orders_per_slot then
      raise exception 'This slot is fully booked for your area' using errcode = '23514';
    end if;
  end if;

  -- Create the hold first so items can reference it. Totals are filled in below.
  begin
    insert into public.checkout_reservations (
      idempotency_key, customer_profile_id, slot_id, zone_id, expires_at
    )
    values (
      p_idempotency_key, v_actor, p_slot_id, p_zone_id,
      now() + make_interval(secs => v_ttl)
    )
    returning * into v_res;
  exception
    when unique_violation then
      -- A concurrent request with the same key won. Return its hold.
      select * into v_res
      from public.checkout_reservations
      where idempotency_key = p_idempotency_key;

      return jsonb_build_object(
        'reservation_id', v_res.id,
        'status', v_res.status,
        'expires_at', v_res.expires_at,
        'subtotal_paise', v_res.subtotal_paise,
        'delivery_fee_paise', v_res.delivery_fee_paise,
        'total_paise', v_res.total_paise,
        'replayed', true
      );
  end;

  v_requested := jsonb_array_length(p_items);
  v_resolved := 0;

  -- Items are processed in ascending product_id order: that is the deadlock-free
  -- lock order for product_stock.
  for v_item in
    select
      v.id as variant_id,
      v.product_id,
      v.pack_weight_g,
      v.price_paise,
      v.cleaning_charge_paise,
      v.is_active as variant_active,
      p.name_en,
      p.is_active as product_active,
      p.is_available,
      x.quantity,
      x.cutting_option_id,
      pco.product_id as cut_allowed,
      coalesce(pco.extra_charge_paise, 0) as cutting_charge_paise
    from jsonb_array_elements(p_items) e
    cross join lateral (
      select
        (e ->> 'variant_id')::uuid as variant_id,
        (e ->> 'quantity')::integer as quantity,
        nullif(e ->> 'cutting_option_id', '')::uuid as cutting_option_id
    ) x
    join public.product_variants v on v.id = x.variant_id
    join public.products p on p.id = v.product_id
    left join public.product_cutting_options pco
      on pco.product_id = v.product_id
     and pco.cutting_option_id = x.cutting_option_id
    order by v.product_id, v.id
  loop
    v_resolved := v_resolved + 1;

    if v_item.quantity is null or v_item.quantity <= 0 or v_item.quantity > 50 then
      raise exception 'Invalid quantity for %', v_item.name_en using errcode = '22023';
    end if;

    if not (v_item.product_active and v_item.is_available and v_item.variant_active) then
      raise exception '% is not available right now', v_item.name_en using errcode = '22023';
    end if;

    -- Reject a cut this product does not offer. The composite FK on the items
    -- table enforces the same rule; this produces a readable message first.
    if v_item.cutting_option_id is not null and v_item.cut_allowed is null then
      raise exception 'That cutting option is not available for %', v_item.name_en
        using errcode = '22023';
    end if;

    v_need := v_item.pack_weight_g * v_item.quantity;

    select * into v_stock
    from public.product_stock
    where product_id = v_item.product_id
    for update;

    if v_stock.available_g < v_need then
      raise exception 'Only % g of % left — please reduce the quantity',
        v_stock.available_g, v_item.name_en
        using errcode = '23514';
    end if;

    update public.product_stock
       set available_g = available_g - v_need,
           reserved_g = reserved_g + v_need,
           updated_at = now()
     where product_id = v_item.product_id;

    insert into public.checkout_reservation_items (
      reservation_id, product_id, variant_id, cutting_option_id,
      quantity, reserved_g, unit_price_paise,
      cleaning_charge_paise, cutting_charge_paise
    )
    values (
      v_res.id, v_item.product_id, v_item.variant_id, v_item.cutting_option_id,
      v_item.quantity, v_need, v_item.price_paise,
      v_item.cleaning_charge_paise, v_item.cutting_charge_paise
    );

    insert into public.stock_movements
      (product_id, movement_type, qty_g, reference_type, reference_id, note, created_by)
    values
      (v_item.product_id, 'reservation', -v_need,
       'checkout_reservation', v_res.id, 'Checkout hold', v_actor);

    v_subtotal := v_subtotal
      + (v_item.price_paise + v_item.cleaning_charge_paise + v_item.cutting_charge_paise)
        * v_item.quantity;
  end loop;

  -- A line referencing a nonexistent variant would otherwise be silently dropped.
  if v_resolved <> v_requested then
    raise exception 'One or more items are no longer in the catalogue'
      using errcode = '22023';
  end if;

  if v_subtotal < v_zone.min_order_paise then
    -- plpgsql's RAISE only substitutes `%` for the next argument — it has no
    -- printf-style width/precision, so a literal `%.2f` prints the value
    -- followed by the four characters ".2f". round()/to_char() first instead.
    raise exception 'Minimum order for this area is %',
      to_char(v_zone.min_order_paise / 100.0, 'FM999999990.00')
      using errcode = '22023';
  end if;

  update public.checkout_reservations
     set subtotal_paise = v_subtotal,
         delivery_fee_paise = v_zone.delivery_fee_paise,
         total_paise = v_subtotal + v_zone.delivery_fee_paise
   where id = v_res.id
  returning * into v_res;

  -- The CHECK on (reserved_count + booked_count <= capacity_orders) is the
  -- final backstop against overbooking.
  update public.delivery_slots
     set reserved_count = reserved_count + 1
   where id = p_slot_id;

  return jsonb_build_object(
    'reservation_id', v_res.id,
    'status', v_res.status,
    'expires_at', v_res.expires_at,
    'subtotal_paise', v_res.subtotal_paise,
    'delivery_fee_paise', v_res.delivery_fee_paise,
    'total_paise', v_res.total_paise,
    'replayed', false
  );
end;
$$;

revoke all on function public.reserve_checkout(text, uuid, uuid, jsonb, integer) from public, anon;
grant execute on function public.reserve_checkout(text, uuid, uuid, jsonb, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Confirm
--
-- Called once payment has succeeded (Phase 2: from the Razorpay webhook / verify
-- step; Phase 1: directly, with a manual or cash payment record). Converts the
-- hold into an order: reserved grams become sold, the slot seat becomes booked.
-- ---------------------------------------------------------------------------

create or replace function public.confirm_reservation(
  p_reservation_id uuid,
  p_recipient_name text,
  p_recipient_phone text,
  p_address_line1 text default null,
  p_address_line2 text default null,
  p_landmark text default null,
  p_city text default 'Chennai',
  p_pincode text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_customer_note text default null,
  p_source public.order_source default 'online',
  p_payment_provider text default 'manual',
  p_payment_reference text default null,
  p_mark_paid boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_res public.checkout_reservations;
  v_slot public.delivery_slots;
  v_zone public.delivery_zones;
  v_order public.orders;
  v_item record;
  v_actor uuid := auth.uid();
begin
  select * into v_res
  from public.checkout_reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'Checkout not found' using errcode = 'P0002';
  end if;

  -- IDOR guard.
  if not (
    public.is_admin()
    or (v_res.customer_profile_id is not null and v_res.customer_profile_id = v_actor)
  ) then
    raise exception 'Not authorised to confirm this checkout' using errcode = '42501';
  end if;

  -- Idempotent: a retried confirmation returns the order already created rather
  -- than deducting stock a second time.
  if v_res.status = 'confirmed' then
    select * into v_order from public.orders where id = v_res.order_id;
    return jsonb_build_object(
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'total_paise', v_order.total_paise,
      'replayed', true
    );
  end if;

  if v_res.status <> 'active' then
    raise exception 'This checkout is no longer active' using errcode = '22023';
  end if;

  if v_res.expires_at <= now() then
    perform public.release_reservation_internal(p_reservation_id, 'expired');
    raise exception 'This checkout expired — please start again' using errcode = '22023';
  end if;

  if p_recipient_name is null or length(trim(p_recipient_name)) = 0 then
    raise exception 'A recipient name is required' using errcode = '22023';
  end if;

  select * into v_slot
  from public.delivery_slots
  where id = v_res.slot_id
  for update;

  select * into v_zone from public.delivery_zones where id = v_res.zone_id;

  insert into public.orders (
    source, customer_profile_id, status, payment_status,
    recipient_name, recipient_phone,
    address_line1, address_line2, landmark, city, pincode, delivery_location,
    zone_id, zone_name,
    slot_id, slot_date, slot_start_time, slot_end_time,
    subtotal_paise, delivery_fee_paise, total_paise,
    customer_note, created_by, confirmed_at
  )
  values (
    p_source, v_res.customer_profile_id, 'confirmed',
    case when p_mark_paid then 'paid'::public.payment_status else 'unpaid'::public.payment_status end,
    trim(p_recipient_name), p_recipient_phone,
    p_address_line1, p_address_line2, p_landmark, p_city, p_pincode,
    case
      when p_lat is not null and p_lng is not null
        then st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography
      else null
    end,
    v_res.zone_id, v_zone.name,
    v_res.slot_id, v_slot.slot_date, v_slot.start_time, v_slot.end_time,
    v_res.subtotal_paise, v_res.delivery_fee_paise, v_res.total_paise,
    p_customer_note, v_actor, now()
  )
  returning * into v_order;

  -- Ascending product_id: the established stock lock order.
  for v_item in
    select
      ri.product_id,
      ri.variant_id,
      ri.cutting_option_id,
      ri.quantity,
      ri.reserved_g,
      ri.unit_price_paise,
      ri.cleaning_charge_paise,
      ri.cutting_charge_paise,
      p.name_en,
      p.name_ta,
      v.label as variant_label,
      v.pack_weight_g,
      co.name_en as cutting_name
    from public.checkout_reservation_items ri
    join public.products p on p.id = ri.product_id
    join public.product_variants v on v.id = ri.variant_id
    left join public.cutting_options co on co.id = ri.cutting_option_id
    where ri.reservation_id = p_reservation_id
    order by ri.product_id, ri.variant_id
  loop
    update public.product_stock
       set reserved_g = greatest(0, reserved_g - v_item.reserved_g),
           sold_g = sold_g + v_item.reserved_g,
           updated_at = now()
     where product_id = v_item.product_id;

    perform public.consume_inventory_fifo(
      v_item.product_id, v_item.reserved_g, false, 'sale_online',
      'order', v_order.id, v_order.order_number, v_actor
    );

    insert into public.order_items (
      order_id, product_id, variant_id, cutting_option_id,
      product_name_en, product_name_ta, variant_label, cutting_name,
      pack_weight_g, unit_price_paise, cleaning_charge_paise, cutting_charge_paise,
      quantity, line_total_paise, consumed_g
    )
    values (
      v_order.id, v_item.product_id, v_item.variant_id, v_item.cutting_option_id,
      v_item.name_en, v_item.name_ta, v_item.variant_label, v_item.cutting_name,
      v_item.pack_weight_g, v_item.unit_price_paise,
      v_item.cleaning_charge_paise, v_item.cutting_charge_paise,
      v_item.quantity,
      (v_item.unit_price_paise + v_item.cleaning_charge_paise + v_item.cutting_charge_paise)
        * v_item.quantity,
      v_item.reserved_g
    );
  end loop;

  -- The seat moves from held to booked; the total stays the same, so the
  -- capacity CHECK cannot be violated here.
  update public.delivery_slots
     set reserved_count = greatest(0, reserved_count - 1),
         booked_count = booked_count + 1
   where id = v_res.slot_id;

  update public.checkout_reservations
     set status = 'confirmed',
         order_id = v_order.id,
         confirmed_at = now()
   where id = p_reservation_id;

  insert into public.payments (
    order_id, provider, provider_payment_id, amount_paise, state, idempotency_key
  )
  values (
    v_order.id, p_payment_provider, p_payment_reference, v_order.total_paise,
    case when p_mark_paid then 'captured'::public.payment_state
         else 'created'::public.payment_state end,
    'order:' || v_order.id::text
  )
  on conflict (idempotency_key) do nothing;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    v_order.id, 'order_confirmed', null, 'confirmed', v_actor,
    jsonb_build_object(
      'reservation_id', p_reservation_id,
      'source', p_source,
      'total_paise', v_order.total_paise
    )
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'total_paise', v_order.total_paise,
    'replayed', false
  );
end;
$$;

revoke all on function public.confirm_reservation(
  uuid, text, text, text, text, text, text, text,
  double precision, double precision, text, public.order_source, text, text, boolean
) from public, anon;
grant execute on function public.confirm_reservation(
  uuid, text, text, text, text, text, text, text,
  double precision, double precision, text, public.order_source, text, text, boolean
) to authenticated;
