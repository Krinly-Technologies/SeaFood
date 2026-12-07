-- Annai Fish World · Delivery confirmation PIN
--
-- Replaces paid SMS OTP. Design:
--   * 6 digits from gen_random_bytes (CSPRNG), not random().
--   * Stored only as a bcrypt hash. No role has SELECT on the table.
--   * Returned in plaintext exactly once, to the issuing admin, at issue time.
--   * Expires with the delivery window.
--   * Verification is rate limited: 5 attempts, then a 15-minute lockout.
--
-- Phase 1 builds and tests issue + verify. Phase 3 wires it into the rider app.

create or replace function public.issue_delivery_pin(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_pin text;
  v_bytes bytea;
  v_order public.orders;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may issue a delivery PIN' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.status in ('delivered', 'cancelled') then
    raise exception 'Cannot issue a PIN for a % order', v_order.status
      using errcode = '22023';
  end if;

  -- Six digits from a cryptographically secure source (never random()).
  v_bytes := gen_random_bytes(3);
  v_pin := lpad(
    (
      (
        (get_byte(v_bytes, 0) << 16)
        | (get_byte(v_bytes, 1) << 8)
        |  get_byte(v_bytes, 2)
      ) % 1000000
    )::text,
    6, '0'
  );

  insert into public.order_delivery_pins (order_id, pin_hash, expires_at)
  values (
    p_order_id,
    crypt(v_pin, gen_salt('bf', 8)),
    coalesce(
      public.business_instant(v_order.slot_date, v_order.slot_end_time),
      now()
    ) + interval '6 hours'
  )
  on conflict (order_id) do update
    set pin_hash = excluded.pin_hash,
        expires_at = excluded.expires_at,
        attempt_count = 0,
        locked_until = null,
        confirmed_at = null,
        issued_at = now();

  perform public.log_audit_event(
    'delivery_pin_issued', 'orders', p_order_id::text, null, null
  );

  -- The only time the plaintext exists outside the client.
  return v_pin;
end;
$$;

revoke all on function public.issue_delivery_pin(uuid) from public, anon;
grant execute on function public.issue_delivery_pin(uuid) to authenticated;

create or replace function public.verify_delivery_pin(
  p_order_id uuid,
  p_pin text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_row public.order_delivery_pins;
  v_ok boolean;
begin
  -- Riders confirm their own deliveries; admins can confirm on their behalf.
  if not (public.is_admin() or public.is_delivery()) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_row
  from public.order_delivery_pins
  where order_id = p_order_id
  for update;

  if not found then
    return false;
  end if;

  if v_row.confirmed_at is not null then
    -- Already confirmed; treat a repeat as success rather than burning an attempt.
    return true;
  end if;

  if v_row.locked_until is not null and v_row.locked_until > now() then
    raise exception 'Too many incorrect attempts — try again later'
      using errcode = '54000';
  end if;

  if v_row.expires_at <= now() then
    raise exception 'This delivery PIN has expired' using errcode = '22023';
  end if;

  v_ok := (v_row.pin_hash = crypt(coalesce(p_pin, ''), v_row.pin_hash));

  if v_ok then
    update public.order_delivery_pins
       set confirmed_at = now(),
           attempt_count = 0,
           locked_until = null
     where order_id = p_order_id;
    return true;
  end if;

  update public.order_delivery_pins
     set attempt_count = attempt_count + 1,
         locked_until = case
           when attempt_count + 1 >= 5 then now() + interval '15 minutes'
           else null
         end
   where order_id = p_order_id;

  return false;
end;
$$;

revoke all on function public.verify_delivery_pin(uuid, text) from public, anon;
grant execute on function public.verify_delivery_pin(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Rider provisioning (admin only — there is no public rider registration)
-- ---------------------------------------------------------------------------

create or replace function public.admin_upsert_rider(
  p_profile_id uuid,
  p_code text,
  p_vehicle_number text default null,
  p_slot_order_capacity integer default 4,
  p_is_active boolean default true
)
returns public.delivery_personnel
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row public.delivery_personnel;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may manage riders' using errcode = '42501';
  end if;

  perform 1 from public.profiles where id = p_profile_id;
  if not found then
    raise exception 'Profile % not found', p_profile_id using errcode = 'P0002';
  end if;

  -- A rider record implies the delivery role.
  update public.profiles set role = 'delivery' where id = p_profile_id and role <> 'delivery';

  insert into public.delivery_personnel
    (profile_id, code, vehicle_number, slot_order_capacity, is_active)
  values
    (p_profile_id, upper(trim(p_code)), p_vehicle_number, p_slot_order_capacity, p_is_active)
  on conflict (profile_id) do update
    set code = excluded.code,
        vehicle_number = excluded.vehicle_number,
        slot_order_capacity = excluded.slot_order_capacity,
        is_active = excluded.is_active
  returning * into v_row;

  -- Deactivating a rider must also close their account for sign-in.
  update public.profiles
     set is_active = p_is_active
   where id = p_profile_id;

  return v_row;
end;
$$;

revoke all on function public.admin_upsert_rider(uuid, text, text, integer, boolean)
  from public, anon;
grant execute on function public.admin_upsert_rider(uuid, text, text, integer, boolean)
  to authenticated;
