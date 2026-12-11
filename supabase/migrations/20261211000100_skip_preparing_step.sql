-- Annai Fish World · Skip the "preparing" status step
--
-- The admin flow had three clicks between a confirmed order and it being
-- ready for a rider: "Start preparing", "Mark ready for dispatch", "Mark
-- dispatched". For a single-store, <=3-rider operation that's friction with
-- no payoff — "preparing" never gated anything (no packing checklist lives
-- on it; the packing checklist is keyed off ready_for_dispatch/dispatched
-- already, see admin_update_packing_checklist). This collapses
-- confirmed -> preparing -> ready_for_dispatch into a single
-- confirmed -> ready_for_dispatch click, which still auto-issues the
-- customer-visible delivery PIN exactly as before
-- (20261209000500_customer_visible_delivery_pin.sql's generate_delivery_pin_internal
-- call is untouched).
--
-- The 'preparing' enum value and order_status label are left in place — this
-- is additive, not a column/type change — so any order already sitting in
-- 'preparing' (there should be none in a fresh dev database, but this stays
-- append-only per CLAUDE.md) can still move forward via the kept
-- 'preparing' -> 'ready_for_dispatch' branch below. New orders simply never
-- land there again.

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
    when 'confirmed'          then p_status = 'ready_for_dispatch'
    -- Legacy: an order already sitting in 'preparing' from before this
    -- migration can still move forward. No new order reaches this branch.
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

-- Grants are already in place; the function signature is unchanged.
