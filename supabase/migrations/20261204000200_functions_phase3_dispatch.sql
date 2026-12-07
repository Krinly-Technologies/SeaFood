-- Annai Fish World · Phase 3 functions — dispatch, rider assignment, GPS,
-- PIN-verified delivery completion and COD settlement.
--
-- LOCK ORDER additions on top of the project-wide order documented in
-- 20261202000800_functions_inventory.sql (advisory lock, checkout_reservations,
-- delivery_slots, product_stock, inventory_batches):
--   * orders row                     — locked first in every function below
--   * delivery_personnel row         — locked to serialise concurrent
--                                       assignments to the same rider
--   * delivery_slots rows            — ascending id, same as reserve_checkout
--   * product_stock                  — ascending product_id, same as elsewhere
--   * a per-rider advisory lock (hashtext('afw:cod_settlement:'||rider))
--     serialises settlement creation for one rider without blocking others.
--
-- SECURITY NOTE (closes a gap in the original Phase 3 draft): admin_update_order_status
-- (20261203000100_commerce_phase2.sql) is amended below to remove the direct
-- dispatched -> delivered transition. Completing a delivery now requires
-- either rider_confirm_delivery (PIN) or admin_force_confirm_delivery (an
-- explicit, reasoned, audited exception). This is a deliberate behavior
-- change; tests/phase2-commerce.test.ts is updated in step with it.

-- ---------------------------------------------------------------------------
-- Close the PIN bypass on the general-purpose status function.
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
    -- dispatched -> delivered no longer goes through here: it must be
    -- PIN-verified (rider_confirm_delivery) or an audited admin exception
    -- (admin_force_confirm_delivery), each of which records who collected
    -- what cash and why a PIN was or wasn't used.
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

  return v_order;
end;
$$;

-- Grants are already in place from 20261203000100_commerce_phase2.sql; the
-- function signature is unchanged, so no re-grant is needed.

-- ---------------------------------------------------------------------------
-- Internal: write off stock that already left the shop and cannot be resold.
--
-- The grams were already deducted from available_g and counted into sold_g
-- at order-confirmation time (consume_inventory_fifo, p_as_wastage = false).
-- A failed/returned delivery does not put them back on a shelf — it moves
-- them from "sold" to "wasted" in the ledger. available_g is never touched,
-- and inventory_batches is left alone too (that gram's consumed_qty_g
-- already correctly reflects that it left the store once).
-- ---------------------------------------------------------------------------

create or replace function public.write_off_delivered_stock(
  p_product_id uuid,
  p_qty_g integer,
  p_reference_type text,
  p_reference_id uuid,
  p_note text,
  p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_stock public.product_stock;
begin
  if p_qty_g <= 0 then
    raise exception 'Quantity must be positive' using errcode = '22023';
  end if;

  select * into v_stock from public.product_stock where product_id = p_product_id for update;

  if not found then
    raise exception 'No stock record for product %', p_product_id using errcode = 'P0002';
  end if;

  if v_stock.sold_g < p_qty_g then
    raise exception 'Cannot write off % g sold — only % g recorded as sold',
      p_qty_g, v_stock.sold_g using errcode = '23514';
  end if;

  update public.product_stock
     set sold_g = sold_g - p_qty_g,
         wasted_g = wasted_g + p_qty_g,
         updated_at = now()
   where product_id = p_product_id;

  insert into public.stock_movements
    (product_id, batch_id, movement_type, qty_g, reference_type, reference_id, note, created_by)
  values
    (p_product_id, null, 'wastage', -p_qty_g, p_reference_type, p_reference_id, p_note, p_actor);
end;
$$;

revoke all on function public.write_off_delivered_stock(uuid, integer, text, uuid, text, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Dispatch suggestion — deterministic nearest-neighbour clustering
--
-- Read-only. For each rider with spare capacity in this slot, repeatedly
-- assigns the nearest still-unassigned order to that rider's route anchor
-- (their last suggested stop, or the store on their first), which clusters
-- nearby stops onto the same rider without any paid routing/AI service.
-- ---------------------------------------------------------------------------

create or replace function public.suggest_rider_assignments(p_slot_id uuid)
returns table (
  order_id uuid,
  suggested_rider_profile_id uuid,
  distance_m integer,
  sequence_no integer
)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_slot public.delivery_slots;
  v_store_point extensions.geography;
  v_rider_ids uuid[];
  v_rider_remaining int[];
  v_rider_anchor extensions.geography[];
  v_seq int[];
  v_order_ids uuid[];
  v_order_locations extensions.geography[];
  v_assigned boolean[];
  v_num_riders int;
  v_num_orders int;
  v_progress boolean;
  v_best_j int;
  v_best_dist double precision;
  v_dist double precision;
  i int;
  j int;
  k int;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may view dispatch suggestions' using errcode = '42501';
  end if;

  select * into v_slot from public.delivery_slots where id = p_slot_id;
  if not found then
    raise exception 'Slot % not found', p_slot_id using errcode = 'P0002';
  end if;

  select location into v_store_point from public.store_profile limit 1;

  select
    coalesce(array_agg(dp.profile_id order by dp.code), array[]::uuid[]),
    coalesce(array_agg(
      greatest(
        0,
        coalesce(ra.slot_order_capacity, dp.slot_order_capacity)
        - (
          select count(*) from public.orders o2
          where o2.rider_profile_id = dp.profile_id
            and o2.slot_id = p_slot_id
            and o2.status not in ('cancelled')
        )
      )
      order by dp.code
    ), array[]::int[])
  into v_rider_ids, v_rider_remaining
  from public.delivery_personnel dp
  left join public.rider_availability ra
    on ra.rider_profile_id = dp.profile_id and ra.available_date = v_slot.slot_date
  where dp.is_active and coalesce(ra.is_available, true);

  select
    coalesce(array_agg(o.id order by o.id), array[]::uuid[]),
    coalesce(array_agg(o.delivery_location order by o.id), array[]::extensions.geography[])
  into v_order_ids, v_order_locations
  from public.orders o
  where o.slot_id = p_slot_id
    and o.rider_profile_id is null
    and o.status in ('preparing', 'ready_for_dispatch')
    and o.delivery_location is not null;

  v_num_riders := coalesce(array_length(v_rider_ids, 1), 0);
  v_num_orders := coalesce(array_length(v_order_ids, 1), 0);

  if v_num_riders = 0 or v_num_orders = 0 then
    return;
  end if;

  if v_store_point is null then
    v_store_point := v_order_locations[1];
  end if;

  v_seq := array_fill(0, array[v_num_riders]);
  v_assigned := array_fill(false, array[v_num_orders]);
  v_rider_anchor := array_fill(v_store_point, array[v_num_riders]);

  for k in 1..v_num_orders loop
    v_progress := false;

    for i in 1..v_num_riders loop
      if v_rider_remaining[i] <= 0 then
        continue;
      end if;

      v_best_j := null;
      v_best_dist := null;

      for j in 1..v_num_orders loop
        if v_assigned[j] then
          continue;
        end if;
        v_dist := st_distance(v_rider_anchor[i], v_order_locations[j]);
        if v_best_j is null or v_dist < v_best_dist then
          v_best_j := j;
          v_best_dist := v_dist;
        end if;
      end loop;

      if v_best_j is not null then
        v_assigned[v_best_j] := true;
        v_rider_remaining[i] := v_rider_remaining[i] - 1;
        v_seq[i] := v_seq[i] + 1;
        v_rider_anchor[i] := v_order_locations[v_best_j];

        order_id := v_order_ids[v_best_j];
        suggested_rider_profile_id := v_rider_ids[i];
        distance_m := round(v_best_dist)::integer;
        sequence_no := v_seq[i];
        return next;

        v_progress := true;
      end if;
    end loop;

    exit when not v_progress;
  end loop;

  return;
end;
$$;

revoke all on function public.suggest_rider_assignments(uuid) from public, anon;
grant execute on function public.suggest_rider_assignments(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: assign or reassign a rider to an order
--
-- Locks the delivery_personnel row for the target rider first, so two
-- concurrent assignment calls for the same rider serialise rather than both
-- reading a stale load count and both succeeding past capacity.
-- ---------------------------------------------------------------------------

create or replace function public.admin_assign_rider(
  p_order_id uuid,
  p_rider_profile_id uuid
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_rider public.delivery_personnel;
  v_roster public.rider_availability;
  v_capacity integer;
  v_current_load integer;
  v_sequence integer;
  v_prior_rider uuid;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may assign riders' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id using errcode = 'P0002';
  end if;

  if v_order.slot_id is null then
    raise exception 'Order has no delivery slot to assign a rider for' using errcode = '22023';
  end if;

  if v_order.status not in ('preparing', 'ready_for_dispatch') then
    raise exception 'Cannot assign a rider to a % order', v_order.status using errcode = '22023';
  end if;

  -- Serialises concurrent assignment attempts for this rider.
  select * into v_rider
  from public.delivery_personnel
  where profile_id = p_rider_profile_id
  for update;

  if not found or not v_rider.is_active then
    raise exception 'Rider % not found or inactive', p_rider_profile_id using errcode = 'P0002';
  end if;

  select * into v_roster
  from public.rider_availability
  where rider_profile_id = p_rider_profile_id and available_date = v_order.slot_date;

  if found and not v_roster.is_available then
    raise exception 'Rider is marked unavailable on %', v_order.slot_date using errcode = '22023';
  end if;

  v_capacity := coalesce(v_roster.slot_order_capacity, v_rider.slot_order_capacity);

  select count(*) into v_current_load
  from public.orders
  where rider_profile_id = p_rider_profile_id
    and slot_id = v_order.slot_id
    and status not in ('cancelled')
    and id <> p_order_id;

  if v_current_load >= v_capacity then
    raise exception 'Rider % is already at capacity (% of % orders) for this slot',
      v_rider.code, v_current_load, v_capacity using errcode = '23514';
  end if;

  v_prior_rider := v_order.rider_profile_id;

  if v_prior_rider is not null and v_prior_rider <> p_rider_profile_id then
    update public.order_rider_assignments
       set status = 'reassigned', ended_at = now(), end_reason = 'Reassigned by admin'
     where order_id = p_order_id and ended_at is null;

    -- Stop exposing the (now stale) position for this order to the customer
    -- or to the previous rider's "active delivery" check.
    update public.rider_locations
       set active_order_id = null
     where active_order_id = p_order_id;
  end if;

  v_sequence := v_current_load + 1;

  update public.orders
     set rider_profile_id = p_rider_profile_id,
         rider_assigned_at = now(),
         delivery_sequence = v_sequence
   where id = p_order_id
  returning * into v_order;

  insert into public.order_rider_assignments
    (order_id, rider_profile_id, status, sequence_no, assigned_by)
  values
    (p_order_id, p_rider_profile_id, 'confirmed', v_sequence, auth.uid());

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values
    (p_order_id, 'rider_assigned', v_order.status, v_order.status, auth.uid(),
     jsonb_build_object('rider_profile_id', p_rider_profile_id, 'sequence_no', v_sequence));

  return v_order;
end;
$$;

revoke all on function public.admin_assign_rider(uuid, uuid) from public, anon;
grant execute on function public.admin_assign_rider(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Rider: self-service availability, capped at the admin-configured ceiling
-- ---------------------------------------------------------------------------

create or replace function public.rider_set_availability(
  p_date date,
  p_is_available boolean,
  p_slot_order_capacity integer default null
)
returns public.rider_availability
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_rider public.delivery_personnel;
  v_row public.rider_availability;
  v_active_orders integer;
begin
  if not public.is_delivery() then
    raise exception 'Only riders may set their own availability' using errcode = '42501';
  end if;

  select * into v_rider from public.delivery_personnel where profile_id = auth.uid();
  if not found then
    raise exception 'No rider record for this account' using errcode = 'P0002';
  end if;

  if p_date < public.business_today() then
    raise exception 'Cannot change availability for a past date' using errcode = '22023';
  end if;

  -- A rider cannot exceed the capacity ceiling admin configured for them.
  if p_slot_order_capacity is not null and p_slot_order_capacity > v_rider.slot_order_capacity then
    raise exception 'Capacity cannot exceed the assigned maximum of %', v_rider.slot_order_capacity
      using errcode = '22023';
  end if;

  if not p_is_available then
    select count(*) into v_active_orders
    from public.orders
    where rider_profile_id = auth.uid()
      and slot_date = p_date
      and status not in ('delivered', 'cancelled');

    if v_active_orders > 0 then
      raise exception
        'You have % order(s) booked on % — ask an admin to reassign them before going unavailable',
        v_active_orders, p_date
        using errcode = '23514';
    end if;
  end if;

  insert into public.rider_availability
    (rider_profile_id, available_date, is_available, slot_order_capacity)
  values
    (auth.uid(), p_date, p_is_available, p_slot_order_capacity)
  on conflict (rider_profile_id, available_date) do update
    set is_available = excluded.is_available,
        slot_order_capacity = excluded.slot_order_capacity
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.rider_set_availability(date, boolean, integer) from public, anon;
grant execute on function public.rider_set_availability(date, boolean, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Rider: start the run ("Out for Delivery")
-- ---------------------------------------------------------------------------

create or replace function public.rider_start_delivery(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
begin
  if not public.is_delivery() then
    raise exception 'Only riders may start a delivery run' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.rider_profile_id is distinct from auth.uid() then
    raise exception 'This order is not assigned to you' using errcode = '42501';
  end if;

  if v_order.status <> 'ready_for_dispatch' then
    raise exception 'Order is %, not ready to dispatch', v_order.status using errcode = '22023';
  end if;

  update public.orders
     set status = 'dispatched', dispatched_at = now()
   where id = p_order_id
  returning * into v_order;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id)
  values (p_order_id, 'status_changed', 'ready_for_dispatch', 'dispatched', auth.uid());

  return v_order;
end;
$$;

revoke all on function public.rider_start_delivery(uuid) from public, anon;
grant execute on function public.rider_start_delivery(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Rider: PIN-verified delivery completion with COD collection
--
-- Returns jsonb rather than raising on a WRONG PIN specifically. This is
-- deliberate: verify_delivery_pin() has already committed its attempt-count
-- increment/lockout as an ordinary write inside this same transaction: if we
-- raised here, the whole transaction (including that write) would roll back
-- and the failed attempt would be silently lost, defeating the PIN's own
-- rate limiting. Only state/authorisation errors (not "PIN was wrong") raise.
-- ---------------------------------------------------------------------------

create or replace function public.rider_confirm_delivery(
  p_order_id uuid,
  p_pin text,
  p_cash_collected_paise integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_pin_ok boolean;
  v_new_payment_status public.payment_status;
begin
  if not public.is_delivery() then
    raise exception 'Only riders may confirm a delivery' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.rider_profile_id is distinct from auth.uid() then
    raise exception 'This order is not assigned to you' using errcode = '42501';
  end if;

  -- Idempotent re-submit: the first successful call already moved this
  -- order to delivered. Treat a retry-safe resubmission as success.
  if v_order.status = 'delivered' then
    return jsonb_build_object('success', true, 'already_delivered', true, 'order', to_jsonb(v_order));
  end if;

  if v_order.status <> 'dispatched' then
    raise exception 'Order is %, not out for delivery', v_order.status using errcode = '22023';
  end if;

  if p_cash_collected_paise is not null and p_cash_collected_paise < 0 then
    raise exception 'Cash collected cannot be negative' using errcode = '22023';
  end if;

  -- verify_delivery_pin() does its own row lock + attempt-count/lockout
  -- bookkeeping; errcodes 54000 (locked) / 22023 (expired) propagate and
  -- abort this transaction too, but with nothing new to lose in THIS call.
  v_pin_ok := public.verify_delivery_pin(p_order_id, p_pin);

  if not v_pin_ok then
    return jsonb_build_object('success', false, 'reason', 'invalid_pin');
  end if;

  -- COD accuracy: never silently mark a partial collection as fully paid.
  v_new_payment_status := v_order.payment_status;
  if v_order.payment_status = 'unpaid' then
    if p_cash_collected_paise is not null and p_cash_collected_paise >= v_order.total_paise then
      v_new_payment_status := 'paid';
    end if;
    -- A null or short collection leaves payment_status = 'unpaid' — the
    -- outstanding balance stays visible via total_paise - cod_collected_paise.
  end if;

  update public.orders
     set status = 'delivered',
         delivered_at = now(),
         cod_collected_paise = p_cash_collected_paise,
         payment_status = v_new_payment_status
   where id = p_order_id and status = 'dispatched'
  returning * into v_order;

  if v_order is null then
    -- Lost a race with another confirmation of the same order.
    select * into v_order from public.orders where id = p_order_id;
    return jsonb_build_object('success', true, 'already_delivered', true, 'order', to_jsonb(v_order));
  end if;

  insert into public.delivery_attempts
    (order_id, rider_profile_id, outcome, cash_collected_paise, created_by)
  values (p_order_id, auth.uid(), 'delivered', p_cash_collected_paise, auth.uid());

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    p_order_id, 'status_changed', 'dispatched', 'delivered', auth.uid(),
    jsonb_build_object(
      'cash_collected_paise', p_cash_collected_paise,
      'expected_paise', v_order.total_paise,
      'shortfall_paise', greatest(0, v_order.total_paise - coalesce(p_cash_collected_paise, 0))
    )
  );

  -- This delivery is over: stop exposing the rider's position for it.
  update public.rider_locations
     set active_order_id = null
   where active_order_id = p_order_id;

  return jsonb_build_object('success', true, 'already_delivered', false, 'order', to_jsonb(v_order));
end;
$$;

revoke all on function public.rider_confirm_delivery(uuid, text, integer) from public, anon;
grant execute on function public.rider_confirm_delivery(uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: audited exception — complete a delivery without (or despite) a PIN
--
-- Mirrors rider_confirm_delivery's guards exactly, minus the PIN check, and
-- requires a reason that is logged on the order_events row.
-- ---------------------------------------------------------------------------

create or replace function public.admin_force_confirm_delivery(
  p_order_id uuid,
  p_reason text,
  p_cash_collected_paise integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_new_payment_status public.payment_status;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may bypass PIN verification' using errcode = '42501';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to bypass PIN verification' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.status = 'delivered' then
    return jsonb_build_object('success', true, 'already_delivered', true, 'order', to_jsonb(v_order));
  end if;

  if v_order.status <> 'dispatched' then
    raise exception 'Order is %, not out for delivery', v_order.status using errcode = '22023';
  end if;

  if p_cash_collected_paise is not null and p_cash_collected_paise < 0 then
    raise exception 'Cash collected cannot be negative' using errcode = '22023';
  end if;

  v_new_payment_status := v_order.payment_status;
  if v_order.payment_status = 'unpaid'
     and p_cash_collected_paise is not null
     and p_cash_collected_paise >= v_order.total_paise then
    v_new_payment_status := 'paid';
  end if;

  update public.orders
     set status = 'delivered',
         delivered_at = now(),
         cod_collected_paise = p_cash_collected_paise,
         payment_status = v_new_payment_status
   where id = p_order_id and status = 'dispatched'
  returning * into v_order;

  insert into public.delivery_attempts
    (order_id, rider_profile_id, outcome, cash_collected_paise, created_by)
  values (p_order_id, v_order.rider_profile_id, 'delivered', p_cash_collected_paise, auth.uid());

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    p_order_id, 'status_changed', 'dispatched', 'delivered', auth.uid(),
    jsonb_build_object(
      'admin_override_reason', p_reason,
      'cash_collected_paise', p_cash_collected_paise,
      'expected_paise', v_order.total_paise,
      'shortfall_paise', greatest(0, v_order.total_paise - coalesce(p_cash_collected_paise, 0))
    )
  );

  perform public.log_audit_event(
    'delivery_pin_bypassed', 'orders', p_order_id::text, null,
    jsonb_build_object('reason', p_reason)
  );

  update public.rider_locations
     set active_order_id = null
   where active_order_id = p_order_id;

  return jsonb_build_object('success', true, 'already_delivered', false, 'order', to_jsonb(v_order));
end;
$$;

revoke all on function public.admin_force_confirm_delivery(uuid, text, integer) from public, anon;
grant execute on function public.admin_force_confirm_delivery(uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Rider or admin: report a failed delivery attempt
--
-- This only records the attempt and returns the order to the (unassigned)
-- dispatch queue. It never decides disposition — rescheduling a perishable
-- order or writing off unsellable stock is an admin-authorised decision, made
-- separately via admin_reschedule_order / admin_return_undeliverable.
-- ---------------------------------------------------------------------------

create or replace function public.rider_report_failed_delivery(
  p_order_id uuid,
  p_reason text
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
begin
  if not (public.is_admin() or public.is_delivery()) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if public.is_delivery() and v_order.rider_profile_id is distinct from auth.uid() then
    raise exception 'This order is not assigned to you' using errcode = '42501';
  end if;

  if v_order.status <> 'dispatched' then
    raise exception 'Order is %, not out for delivery', v_order.status using errcode = '22023';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  insert into public.delivery_attempts
    (order_id, rider_profile_id, outcome, failure_reason, created_by)
  values (p_order_id, v_order.rider_profile_id, 'failed', p_reason, auth.uid());

  update public.orders
     set status = 'ready_for_dispatch',
         rider_profile_id = null,
         rider_assigned_at = null,
         delivery_sequence = null
   where id = p_order_id
  returning * into v_order;

  update public.order_rider_assignments
     set status = 'cancelled', ended_at = now(), end_reason = 'Failed delivery attempt'
   where order_id = p_order_id and ended_at is null;

  update public.rider_locations
     set active_order_id = null
   where active_order_id = p_order_id;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    p_order_id, 'delivery_attempt_failed', 'dispatched', 'ready_for_dispatch', auth.uid(),
    jsonb_build_object('reason', p_reason)
  );

  return v_order;
end;
$$;

revoke all on function public.rider_report_failed_delivery(uuid, text) from public, anon;
grant execute on function public.rider_report_failed_delivery(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: reschedule to a near-term slot (freshness-bounded)
--
-- Capped to the next calendar day after the order's original slot date —
-- perishable seafood sitting any longer is a quality/safety call, not a
-- scheduling convenience, so it requires admin_return_undeliverable instead.
-- ---------------------------------------------------------------------------

create or replace function public.admin_reschedule_order(
  p_order_id uuid,
  p_new_slot_id uuid,
  p_reason text
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_old_slot public.delivery_slots;
  v_new_slot public.delivery_slots;
  v_capacity integer;
  v_first_id uuid;
  v_second_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may reschedule a delivery' using errcode = '42501';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required to reschedule' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.status <> 'ready_for_dispatch' then
    raise exception 'Order is %, not awaiting dispatch', v_order.status using errcode = '22023';
  end if;

  if v_order.slot_id is null then
    raise exception 'Order has no slot to reschedule from' using errcode = '22023';
  end if;

  -- Lock both slot rows in a fixed order (ascending id) to avoid deadlocking
  -- against a concurrent reschedule touching the same two slots in reverse.
  if v_order.slot_id < p_new_slot_id then
    v_first_id := v_order.slot_id;
    v_second_id := p_new_slot_id;
  else
    v_first_id := p_new_slot_id;
    v_second_id := v_order.slot_id;
  end if;

  perform 1 from public.delivery_slots where id = v_first_id for update;
  perform 1 from public.delivery_slots where id = v_second_id for update;

  select * into v_old_slot from public.delivery_slots where id = v_order.slot_id;
  select * into v_new_slot from public.delivery_slots where id = p_new_slot_id;

  if v_new_slot is null then
    raise exception 'Target slot % not found', p_new_slot_id using errcode = 'P0002';
  end if;

  if v_new_slot.slot_date < v_old_slot.slot_date
     or v_new_slot.slot_date > v_old_slot.slot_date + 1 then
    raise exception
      'Seafood freshness: can only reschedule within one day of the original slot (%)',
      v_old_slot.slot_date using errcode = '22023';
  end if;

  if v_new_slot.is_blocked then
    raise exception 'Target slot is blocked' using errcode = '22023';
  end if;

  v_capacity := public.effective_slot_capacity(p_new_slot_id);
  if v_new_slot.reserved_count + v_new_slot.booked_count >= v_capacity then
    raise exception 'Target slot has no remaining capacity' using errcode = '23514';
  end if;

  update public.delivery_slots set booked_count = greatest(0, booked_count - 1) where id = v_old_slot.id;
  update public.delivery_slots set booked_count = booked_count + 1 where id = v_new_slot.id;

  -- Rescheduling re-enters the dispatch queue unassigned.
  if v_order.rider_profile_id is not null then
    update public.rider_locations set active_order_id = null where active_order_id = p_order_id;
    update public.order_rider_assignments
       set status = 'cancelled', ended_at = now(), end_reason = 'Rescheduled'
     where order_id = p_order_id and ended_at is null;
  end if;

  update public.orders
     set slot_id = v_new_slot.id,
         slot_date = v_new_slot.slot_date,
         slot_start_time = v_new_slot.start_time,
         slot_end_time = v_new_slot.end_time,
         rider_profile_id = null,
         rider_assigned_at = null,
         delivery_sequence = null
   where id = p_order_id
  returning * into v_order;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    p_order_id, 'rescheduled', 'ready_for_dispatch', 'ready_for_dispatch', auth.uid(),
    jsonb_build_object('reason', p_reason, 'old_slot_id', v_old_slot.id, 'new_slot_id', v_new_slot.id)
  );

  return v_order;
end;
$$;

revoke all on function public.admin_reschedule_order(uuid, uuid, text) from public, anon;
grant execute on function public.admin_reschedule_order(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: return as unsellable — the stock disposition that must never
-- restore available_g.
-- ---------------------------------------------------------------------------

create or replace function public.admin_return_undeliverable(
  p_order_id uuid,
  p_reason text
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_item record;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may write off an undeliverable order' using errcode = '42501';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.status not in ('dispatched', 'ready_for_dispatch') then
    raise exception 'Order is %, cannot be returned as undeliverable', v_order.status
      using errcode = '22023';
  end if;

  for v_item in
    select product_id, consumed_g from public.order_items where order_id = p_order_id
    order by product_id
  loop
    perform public.write_off_delivered_stock(
      v_item.product_id, v_item.consumed_g, 'order_returned_undeliverable', p_order_id,
      p_reason, auth.uid()
    );
  end loop;

  if v_order.status = 'dispatched' and v_order.rider_profile_id is not null then
    update public.rider_locations set active_order_id = null where active_order_id = p_order_id;
  end if;

  if v_order.status = 'ready_for_dispatch' and v_order.slot_id is not null then
    update public.delivery_slots
       set booked_count = greatest(0, booked_count - 1)
     where id = v_order.slot_id;
  end if;

  update public.orders
     set status = 'cancelled',
         cancelled_at = now(),
         cancellation_reason = p_reason
   where id = p_order_id
  returning * into v_order;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    p_order_id, 'returned_undeliverable', 'dispatched', 'cancelled', auth.uid(),
    jsonb_build_object('reason', p_reason)
  );

  perform public.log_audit_event(
    'order_returned_undeliverable', 'orders', p_order_id::text, null,
    jsonb_build_object('reason', p_reason)
  );

  return v_order;
end;
$$;

revoke all on function public.admin_return_undeliverable(uuid, text) from public, anon;
grant execute on function public.admin_return_undeliverable(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Rider: GPS ping — only while actively out on a dispatched delivery
--
-- Privacy: rejects the ping outright if the rider has no dispatched order at
-- all, and ignores (nulls out) any p_order_id that isn't one of the rider's
-- own currently-dispatched orders, so a location can never be associated
-- with — and therefore never exposed against — someone else's delivery.
-- ---------------------------------------------------------------------------

create or replace function public.ping_rider_location(
  p_lat double precision,
  p_lng double precision,
  p_accuracy_m real default null,
  p_heading real default null,
  p_speed_mps real default null,
  p_order_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_active_count integer;
  v_order_valid boolean := false;
begin
  if not public.is_delivery() then
    raise exception 'Only riders may share location' using errcode = '42501';
  end if;

  select count(*) into v_active_count
  from public.orders
  where rider_profile_id = auth.uid() and status = 'dispatched';

  if v_active_count = 0 then
    raise exception 'No active delivery — location sharing requires a dispatched order'
      using errcode = '22023';
  end if;

  if p_order_id is not null then
    select true into v_order_valid
    from public.orders
    where id = p_order_id and rider_profile_id = auth.uid() and status = 'dispatched';
  end if;

  insert into public.rider_locations
    (rider_profile_id, location, accuracy_m, heading, speed_mps, active_order_id, recorded_at, updated_at)
  values (
    auth.uid(),
    st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
    p_accuracy_m, p_heading, p_speed_mps,
    case when v_order_valid then p_order_id else null end,
    now(), now()
  )
  on conflict (rider_profile_id) do update
    set location = excluded.location,
        accuracy_m = excluded.accuracy_m,
        heading = excluded.heading,
        speed_mps = excluded.speed_mps,
        active_order_id = excluded.active_order_id,
        recorded_at = excluded.recorded_at,
        updated_at = now();
end;
$$;

revoke all on function public.ping_rider_location(
  double precision, double precision, real, real, real, uuid
) from public, anon;
grant execute on function public.ping_rider_location(
  double precision, double precision, real, real, real, uuid
) to authenticated;

-- ---------------------------------------------------------------------------
-- COD settlement
-- ---------------------------------------------------------------------------

create or replace function public.admin_create_cod_settlement(p_rider_profile_id uuid)
returns public.cod_settlements
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_settlement public.cod_settlements;
  v_expected integer;
  v_collected integer;
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may create a settlement' using errcode = '42501';
  end if;

  -- Serialises settlement creation per rider without blocking other riders.
  perform pg_advisory_xact_lock(hashtext('afw:cod_settlement:' || p_rider_profile_id::text));

  perform 1 from public.delivery_personnel where profile_id = p_rider_profile_id;
  if not found then
    raise exception 'Rider % not found', p_rider_profile_id using errcode = 'P0002';
  end if;

  select coalesce(sum(total_paise), 0), coalesce(sum(cod_collected_paise), 0), count(*)
  into v_expected, v_collected, v_count
  from public.orders
  where rider_profile_id = p_rider_profile_id
    and cod_collected_paise is not null
    and cod_settlement_id is null;

  if v_count = 0 then
    raise exception 'No uncollected-but-unsettled cash for this rider' using errcode = '22023';
  end if;

  insert into public.cod_settlements
    (rider_profile_id, expected_total_paise, collected_total_paise, order_count, status)
  values (p_rider_profile_id, v_expected, v_collected, v_count, 'pending')
  returning * into v_settlement;

  -- Stamping the settlement id removes these orders from the next
  -- aggregation in the same transaction, preventing double-settlement.
  update public.orders
     set cod_settlement_id = v_settlement.id
   where rider_profile_id = p_rider_profile_id
     and cod_collected_paise is not null
     and cod_settlement_id is null;

  return v_settlement;
end;
$$;

revoke all on function public.admin_create_cod_settlement(uuid) from public, anon;
grant execute on function public.admin_create_cod_settlement(uuid) to authenticated;

create or replace function public.admin_confirm_cod_settlement(
  p_settlement_id uuid,
  p_notes text default null
)
returns public.cod_settlements
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_settlement public.cod_settlements;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may confirm a settlement' using errcode = '42501';
  end if;

  update public.cod_settlements
     set status = 'settled', settled_at = now(), settled_by = auth.uid(), notes = p_notes
   where id = p_settlement_id and status = 'pending'
  returning * into v_settlement;

  if v_settlement is null then
    raise exception 'Settlement not found or already settled' using errcode = '22023';
  end if;

  perform public.log_audit_event(
    'cod_settlement_confirmed', 'cod_settlements', p_settlement_id::text, null,
    jsonb_build_object('collected_total_paise', v_settlement.collected_total_paise)
  );

  return v_settlement;
end;
$$;

revoke all on function public.admin_confirm_cod_settlement(uuid, text) from public, anon;
grant execute on function public.admin_confirm_cod_settlement(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: packing checklist audit trail
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_packing_checklist(
  p_order_id uuid,
  p_checklist jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may update the packing checklist' using errcode = '42501';
  end if;

  update public.orders
     set packing_checklist = coalesce(p_checklist, '{}'::jsonb)
   where id = p_order_id
  returning * into v_order;

  if v_order is null then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  return v_order;
end;
$$;

revoke all on function public.admin_update_packing_checklist(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_packing_checklist(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: push notification token lookup/cleanup
--
-- push_subscriptions' own RLS policy (push_subscriptions_all_own) is strictly
-- own-row — correct for a rider or customer managing their own device
-- tokens, but every real push send in this app is triggered by an admin
-- action notifying someone else (admin assigns a rider -> notify the rider;
-- admin advances an order -> notify the customer). Rather than route that
-- through src/lib/supabase/admin.ts (CLAUDE.md: never from anything a request
-- can reach), these two narrow, admin-gated RPCs are the actual authorization
-- boundary for cross-profile token access, same pattern as every other
-- SECURITY DEFINER function here.
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_push_tokens(p_profile_id uuid)
returns setof text
language sql
security definer
stable
set search_path = pg_catalog, public
as $$
  select token from public.push_subscriptions
  where profile_id = p_profile_id and public.is_admin();
$$;

revoke all on function public.admin_list_push_tokens(uuid) from public, anon;
grant execute on function public.admin_list_push_tokens(uuid) to authenticated;

create or replace function public.admin_delete_push_tokens(p_tokens text[])
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators may clear push tokens' using errcode = '42501';
  end if;

  delete from public.push_subscriptions where token = any(p_tokens);
end;
$$;

revoke all on function public.admin_delete_push_tokens(text[]) from public, anon;
grant execute on function public.admin_delete_push_tokens(text[]) to authenticated;
