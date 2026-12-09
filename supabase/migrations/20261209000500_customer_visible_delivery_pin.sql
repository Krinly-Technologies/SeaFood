-- Annai Fish World · Show the delivery PIN to the customer in-app
--
-- Previously the PIN existed in plaintext for exactly one moment — returned
-- to the admin at issue time — and was relayed to the customer by phone or
-- WhatsApp by hand (see 20261202000830_functions_delivery_pin.sql's header).
-- That required an admin action every time and meant the customer had no
-- record of their own PIN inside the app.
--
-- This migration makes the PIN auto-generate (no admin click required) the
-- moment an order becomes ready_for_dispatch, and exposes it to that order's
-- own customer through a narrow, ownership-checked RPC — never a direct
-- table grant. This is a deliberate, scoped loosening of the original
-- "stored only as a hash, no role has SELECT on the table" stance: the
-- plaintext now also lives in a new `pin_plain` column so it can be read
-- back. The bcrypt hash, rate limiting and lockout logic that
-- verify_delivery_pin relies on are completely unchanged — only read access
-- to the plaintext column is added, scoped to the order's own customer and
-- to admins, via a SECURITY DEFINER function with its own ownership check.
-- The table itself still has no grants and no RLS policy for anyone.

alter table public.order_delivery_pins add column if not exists pin_plain text;

comment on column public.order_delivery_pins.pin_plain is
  'Plaintext PIN, kept so the owning customer can see it in-app. Never '
  'selectable directly — only through get_my_delivery_pin()/issue_delivery_pin(), '
  'each with its own ownership/role check. pin_hash remains the source of '
  'truth for verify_delivery_pin().';

-- ---------------------------------------------------------------------------
-- Shared generation logic, factored out of issue_delivery_pin so the
-- automatic (status-transition-triggered) path and the manual admin path
-- stay byte-for-byte identical instead of two copies drifting apart.
-- Not grantable to anyone — callable only from another SECURITY DEFINER
-- function in this schema, same pattern as other internal helpers.
-- ---------------------------------------------------------------------------

create or replace function public.generate_delivery_pin_internal(p_order_id uuid)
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
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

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

  insert into public.order_delivery_pins (order_id, pin_hash, pin_plain, expires_at)
  values (
    p_order_id,
    crypt(v_pin, gen_salt('bf', 8)),
    v_pin,
    coalesce(
      public.business_instant(v_order.slot_date, v_order.slot_end_time),
      now()
    ) + interval '6 hours'
  )
  on conflict (order_id) do update
    set pin_hash = excluded.pin_hash,
        pin_plain = excluded.pin_plain,
        expires_at = excluded.expires_at,
        attempt_count = 0,
        locked_until = null,
        confirmed_at = null,
        issued_at = now();

  return v_pin;
end;
$$;

revoke all on function public.generate_delivery_pin_internal(uuid) from public, anon, authenticated;

-- issue_delivery_pin keeps its admin-only check and its return-plaintext-once
-- contract (still useful as a manual "regenerate and read it to me" fallback
-- for a customer who isn't using the app), now backed by the shared helper.
create or replace function public.issue_delivery_pin(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_order public.orders;
  v_pin text;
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

  v_pin := public.generate_delivery_pin_internal(p_order_id);

  perform public.log_audit_event(
    'delivery_pin_issued', 'orders', p_order_id::text, null, null
  );

  return v_pin;
end;
$$;

revoke all on function public.issue_delivery_pin(uuid) from public, anon;
grant execute on function public.issue_delivery_pin(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Auto-issue on the ready_for_dispatch transition — the earliest status the
-- PIN is ever needed for (also covers the later ready_for_dispatch ->
-- dispatched step, since the PIN persists until confirmed or expired).
-- admin_update_order_status is recreated as-is otherwise: see
-- 20261204000200_functions_phase3_dispatch.sql for the status-transition
-- table this must stay in step with.
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_order_status(
  p_order_id uuid,
  p_status public.order_status
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_from public.order_status;
  v_allowed boolean;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may update order status' using errcode = '42501';
  end if;

  if p_status = 'cancelled' then
    raise exception 'Use cancel_order() to cancel an order' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  v_from := v_order.status;

  v_allowed := case v_from
    when 'pending_payment'    then p_status = 'confirmed'
    when 'confirmed'          then p_status = 'preparing'
    when 'preparing'          then p_status = 'ready_for_dispatch'
    when 'ready_for_dispatch' then p_status = 'dispatched'
    else false
  end;

  if not v_allowed then
    raise exception 'Cannot move an order from % to %', v_from, p_status
      using errcode = '22023';
  end if;

  update public.orders
     set status = p_status,
         dispatched_at = case when p_status = 'dispatched' then now() else dispatched_at end
   where id = p_order_id
  returning * into v_order;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id)
  values (p_order_id, 'status_changed', v_from, p_status, auth.uid());

  if p_status = 'ready_for_dispatch' then
    perform public.generate_delivery_pin_internal(p_order_id);
    perform public.log_audit_event(
      'delivery_pin_issued', 'orders', p_order_id::text, null, null
    );
  end if;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Customer-facing read: the order's own customer (or an admin) can fetch the
-- current plaintext PIN. Ownership is checked here, not via RLS on the
-- table — the table still grants nothing to anyone directly.
-- ---------------------------------------------------------------------------

create or replace function public.get_my_delivery_pin(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_row public.order_delivery_pins;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if not (public.is_admin() or v_order.customer_profile_id = auth.uid()) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_row from public.order_delivery_pins where order_id = p_order_id;
  if not found then
    return null;
  end if;

  if v_row.confirmed_at is not null or v_row.expires_at <= now() then
    return null;
  end if;

  return v_row.pin_plain;
end;
$$;

revoke all on function public.get_my_delivery_pin(uuid) from public, anon;
grant execute on function public.get_my_delivery_pin(uuid) to authenticated;
