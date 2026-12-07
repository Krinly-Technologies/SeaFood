-- Annai Fish World · Checkout engine — combo support
--
-- Replaces reserve_checkout(..., p_coupon_code) / release_reservation_internal /
-- confirm_reservation in full (create or replace; migrations are append-only,
-- functions are not tables — see CLAUDE.md). Based on the Phase 2 coupon-aware
-- versions in 20261203000100_commerce_phase2.sql, not the Phase 1 ones they
-- superseded. Behaviour for an ordinary, non-combo cart is unchanged
-- byte-for-byte; every new branch below is gated on `is_combo`.
--
-- LOCK ORDER is unchanged, but reserve_checkout's stock-locking phase is now
-- two passes instead of one, specifically to keep that order correct once a
-- combo can touch several *component* product_ids that do not share the
-- combo's own product_id and are not contiguous with it in cart order:
--
--   Pass A (no locks) walks the cart and, for every line, resolves what it
--   needs: a direct line needs its own product_id; a combo line expands into
--   one need per combo_items row, against the *component* product_id — the
--   combo's own product_id is never locked or deducted (see
--   20261206000200_combos.sql's header for why).
--
--   Pass B aggregates every need (combo-expanded and direct) by product_id —
--   a product bought both inside a combo and on its own in the same cart
--   collapses to one lock and one deduction, which is strictly more correct
--   than locking it twice — and locks/validates/deducts in ascending
--   product_id order, exactly preserving the documented rule.
--
--   Pass C (no new locks — the deductions already happened in Pass B) inserts
--   the customer-visible checkout_reservation_items row per cart line (a
--   combo line gets exactly one row, at its bundle price, like any other
--   product) plus, for a combo line, one checkout_reservation_combo_components
--   ledger row per component, recording exactly what Pass B drew down so it
--   can be reversed or consumed precisely later.
--
-- A combo's own product_variants.pack_weight_g must equal the sum of its
-- combo_items.component_pack_weight_g — order_items_consumed_consistent
-- requires consumed_g = pack_weight_g * quantity, and a combo's consumed_g is
-- that sum. Pass A checks this defensively (clear 22023 instead of a raw
-- 23514) — kept in sync automatically by the admin combo form.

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
  v_combo_item record;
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
    -- A combo line's own product_id never carries real stock (see
    -- 20261206000200_combos.sql) — this is a harmless no-op for it; the real
    -- reversal for its components happens in the loop below.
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

  for v_combo_item in
    select crc.component_product_id, crc.reserved_g
    from public.checkout_reservation_combo_components crc
    join public.checkout_reservation_items ri on ri.id = crc.reservation_item_id
    where ri.reservation_id = p_reservation_id
    order by crc.component_product_id
  loop
    update public.product_stock
       set available_g = available_g + v_combo_item.reserved_g,
           reserved_g = greatest(0, reserved_g - v_combo_item.reserved_g),
           updated_at = now()
     where product_id = v_combo_item.component_product_id;

    insert into public.stock_movements
      (product_id, movement_type, qty_g, reference_type, reference_id, note)
    values
      (v_combo_item.component_product_id, 'reservation_release', v_combo_item.reserved_g,
       'checkout_reservation', p_reservation_id, p_status::text || ':combo');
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

-- CREATE OR REPLACE only replaces a function with an IDENTICAL parameter
-- list, so this matches the Phase 2 6-argument signature exactly — no DROP
-- needed here (unlike Phase 2's own migration, which changed the signature).
create or replace function public.reserve_checkout(
  p_idempotency_key text,
  p_slot_id uuid,
  p_zone_id uuid,
  p_items jsonb,
  p_ttl_seconds integer default 900,
  p_coupon_code text default null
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
  v_combo_item record;
  v_lock record;
  v_capacity integer;
  v_zone_committed integer;
  v_prep_lead integer;
  v_starts_at timestamptz;
  v_subtotal integer := 0;
  v_need integer;
  v_combo_need integer;
  v_combo_total_g integer;
  v_requested integer;
  v_resolved integer;
  v_reservation_item_id uuid;
  v_actor uuid := auth.uid();
  v_ttl integer := greatest(60, least(coalesce(p_ttl_seconds, 900), 3600));
  v_coupon jsonb;
  v_discount integer := 0;
  v_coupon_id uuid;
  v_coupon_code text;
  v_free_delivery_threshold integer;
  v_delivery_fee integer;
  v_lock_product_ids uuid[] := '{}';
  v_lock_needs integer[] := '{}';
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
        'discount_paise', v_res.discount_paise,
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
        'discount_paise', v_res.discount_paise,
        'total_paise', v_res.total_paise,
        'replayed', true
      );
  end;

  v_requested := jsonb_array_length(p_items);
  v_resolved := 0;

  -- Pass A: resolve and validate every cart line, and build the aggregated
  -- lock/need arrays — no locks taken yet, so order here does not matter.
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
      p.is_combo,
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

    if v_item.is_combo then
      v_combo_need := 0;
      v_combo_total_g := 0;

      for v_combo_item in
        select
          ci.component_product_id,
          ci.component_pack_weight_g,
          cp.name_en as component_name,
          cp.is_active as component_active,
          cp.is_available as component_available
        from public.combo_items ci
        join public.products cp on cp.id = ci.component_product_id
        where ci.combo_product_id = v_item.product_id
      loop
        v_combo_need := v_combo_need + 1;
        v_combo_total_g := v_combo_total_g + v_combo_item.component_pack_weight_g;

        if not (v_combo_item.component_active and v_combo_item.component_available) then
          raise exception '% is not available right now, so the % combo cannot be ordered',
            v_combo_item.component_name, v_item.name_en
            using errcode = '22023';
        end if;

        v_lock_product_ids := v_lock_product_ids || v_combo_item.component_product_id;
        v_lock_needs := v_lock_needs
          || (v_combo_item.component_pack_weight_g * v_item.quantity);
      end loop;

      if v_combo_need = 0 then
        raise exception '% has no components configured', v_item.name_en
          using errcode = '22023';
      end if;

      -- order_items_consumed_consistent requires consumed_g = pack_weight_g *
      -- quantity. For a combo, consumed_g is the sum across every component, so
      -- the combo's own variant.pack_weight_g must equal that sum — kept in
      -- sync automatically by the admin combo form, checked here defensively
      -- so a stale value fails with a clear message instead of a raw 23514.
      if v_item.pack_weight_g <> v_combo_total_g then
        raise exception '% is misconfigured (pack weight out of sync with its components) — ask an admin to resave it',
          v_item.name_en
          using errcode = '22023';
      end if;
    else
      v_lock_product_ids := v_lock_product_ids || v_item.product_id;
      v_lock_needs := v_lock_needs || (v_item.pack_weight_g * v_item.quantity);
    end if;
  end loop;

  -- A line referencing a nonexistent variant would otherwise be silently dropped.
  if v_resolved <> v_requested then
    raise exception 'One or more items are no longer in the catalogue'
      using errcode = '22023';
  end if;

  -- Pass B: lock, validate and deduct in ascending product_id order — the
  -- established, deadlock-free lock order — with needs aggregated across every
  -- cart line and every combo expansion that shares a product_id.
  for v_lock in
    select u.product_id, sum(u.need_g)::integer as need_g, p.name_en
    from unnest(v_lock_product_ids, v_lock_needs) as u(product_id, need_g)
    join public.products p on p.id = u.product_id
    group by u.product_id, p.name_en
    order by u.product_id
  loop
    select * into v_stock
    from public.product_stock
    where product_id = v_lock.product_id
    for update;

    if v_stock.available_g < v_lock.need_g then
      raise exception 'Only % g of % left — please reduce the quantity',
        v_stock.available_g, v_lock.name_en
        using errcode = '23514';
    end if;

    update public.product_stock
       set available_g = available_g - v_lock.need_g,
           reserved_g = reserved_g + v_lock.need_g,
           updated_at = now()
     where product_id = v_lock.product_id;

    insert into public.stock_movements
      (product_id, movement_type, qty_g, reference_type, reference_id, note, created_by)
    values
      (v_lock.product_id, 'reservation', -v_lock.need_g,
       'checkout_reservation', v_res.id, 'Checkout hold', v_actor);
  end loop;

  -- Pass C: insert the customer-visible reservation line per cart item (a
  -- combo gets exactly one row, at its bundle price) and, for a combo, the
  -- component ledger rows that record what Pass B actually drew down.
  for v_item in
    select
      v.id as variant_id,
      v.product_id,
      v.pack_weight_g,
      v.price_paise,
      v.cleaning_charge_paise,
      p.is_combo,
      x.quantity,
      x.cutting_option_id,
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
    if v_item.is_combo then
      select coalesce(sum(ci.component_pack_weight_g), 0) * v_item.quantity
        into v_need
      from public.combo_items ci
      where ci.combo_product_id = v_item.product_id;
    else
      v_need := v_item.pack_weight_g * v_item.quantity;
    end if;

    insert into public.checkout_reservation_items (
      reservation_id, product_id, variant_id, cutting_option_id,
      quantity, reserved_g, unit_price_paise,
      cleaning_charge_paise, cutting_charge_paise
    )
    values (
      v_res.id, v_item.product_id, v_item.variant_id, v_item.cutting_option_id,
      v_item.quantity, v_need, v_item.price_paise,
      v_item.cleaning_charge_paise, v_item.cutting_charge_paise
    )
    returning id into v_reservation_item_id;

    if v_item.is_combo then
      for v_combo_item in
        select ci.component_product_id, ci.component_pack_weight_g
        from public.combo_items ci
        where ci.combo_product_id = v_item.product_id
      loop
        insert into public.checkout_reservation_combo_components (
          reservation_item_id, component_product_id, reserved_g
        )
        values (
          v_reservation_item_id, v_combo_item.component_product_id,
          v_combo_item.component_pack_weight_g * v_item.quantity
        );
      end loop;
    end if;

    v_subtotal := v_subtotal
      + (v_item.price_paise + v_item.cleaning_charge_paise + v_item.cutting_charge_paise)
        * v_item.quantity;
  end loop;

  if v_subtotal < v_zone.min_order_paise then
    raise exception 'Minimum order for this area is %',
      to_char(v_zone.min_order_paise / 100.0, 'FM999999990.00')
      using errcode = '22023';
  end if;

  if p_coupon_code is not null and length(trim(p_coupon_code)) > 0 then
    v_coupon := public.validate_coupon(p_coupon_code, v_subtotal);

    if (v_coupon ->> 'valid')::boolean then
      v_discount := (v_coupon ->> 'discount_paise')::integer;
      v_coupon_id := (v_coupon ->> 'coupon_id')::uuid;
      v_coupon_code := v_coupon ->> 'code';
    else
      -- The coupon box rejects bad codes before this point is reached in the UI,
      -- but a stale/raced code must not silently apply at checkout time either.
      raise exception '%', coalesce(v_coupon ->> 'message', 'This coupon is no longer valid')
        using errcode = '22023';
    end if;
  end if;

  -- Free-delivery threshold: admin-configurable (business_settings key, absent
  -- = disabled), applied here — the one place that actually sets
  -- delivery_fee_paise — so a storefront "X more for free delivery" message is
  -- never a hollow claim (see CLAUDE.md / the Pass 2 "no fabricated ... claims"
  -- instruction). zone.delivery_fee_paise stays the reference full fee.
  select (value #>> '{}')::integer into v_free_delivery_threshold
  from public.business_settings
  where key = 'free_delivery_threshold_paise';

  v_delivery_fee := case
    when v_free_delivery_threshold is not null and v_subtotal >= v_free_delivery_threshold
      then 0
    else v_zone.delivery_fee_paise
  end;

  update public.checkout_reservations
     set subtotal_paise = v_subtotal,
         delivery_fee_paise = v_delivery_fee,
         discount_paise = v_discount,
         coupon_id = v_coupon_id,
         coupon_code = v_coupon_code,
         total_paise = v_subtotal + v_delivery_fee - v_discount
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
    'discount_paise', v_res.discount_paise,
    'total_paise', v_res.total_paise,
    'replayed', false
  );
end;
$$;

revoke all on function public.reserve_checkout(text, uuid, uuid, jsonb, integer, text) from public, anon;
grant execute on function public.reserve_checkout(text, uuid, uuid, jsonb, integer, text) to authenticated;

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
  v_combo_item record;
  v_actor uuid := auth.uid();
  v_cod_limit integer;
  v_cod_outstanding integer;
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

  -- Cash-on-Delivery abuse guard: cap how many unpaid orders one customer can
  -- have in flight at once. Configurable, defaults to 3. Only applies to unpaid
  -- (COD) orders — a paid order never counts against this.
  if not p_mark_paid and v_res.customer_profile_id is not null then
    select coalesce((value #>> '{}')::integer, 3) into v_cod_limit
    from public.business_settings
    where key = 'max_outstanding_cod_orders';

    v_cod_limit := coalesce(v_cod_limit, 3);

    select count(*) into v_cod_outstanding
    from public.orders
    where customer_profile_id = v_res.customer_profile_id
      and payment_status = 'unpaid'
      and status not in ('cancelled', 'delivered');

    if v_cod_outstanding >= v_cod_limit then
      raise exception
        'You have % Cash on Delivery orders awaiting delivery — please receive one before placing another',
        v_cod_outstanding
        using errcode = '54000';
    end if;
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
    subtotal_paise, delivery_fee_paise, discount_paise, total_paise,
    coupon_id, coupon_code,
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
    v_res.subtotal_paise, v_res.delivery_fee_paise, v_res.discount_paise, v_res.total_paise,
    v_res.coupon_id, v_res.coupon_code,
    p_customer_note, v_actor, now()
  )
  returning * into v_order;

  -- Ascending product_id: the established stock lock order. A combo's own
  -- product_id never carries real stock (see 20261206000200_combos.sql), so
  -- this update is a harmless no-op for it; its components are consumed in
  -- the loop below, keyed by the ledger Pass C of reserve_checkout wrote.
  for v_item in
    select
      ri.id as reservation_item_id,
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
      p.is_combo,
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
    if not v_item.is_combo then
      update public.product_stock
         set reserved_g = greatest(0, reserved_g - v_item.reserved_g),
             sold_g = sold_g + v_item.reserved_g,
             updated_at = now()
       where product_id = v_item.product_id;

      perform public.consume_inventory_fifo(
        v_item.product_id, v_item.reserved_g, false, 'sale_online',
        'order', v_order.id, v_order.order_number, v_actor
      );
    end if;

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

    if v_item.is_combo then
      for v_combo_item in
        select component_product_id, reserved_g
        from public.checkout_reservation_combo_components
        where reservation_item_id = v_item.reservation_item_id
        order by component_product_id
      loop
        update public.product_stock
           set reserved_g = greatest(0, reserved_g - v_combo_item.reserved_g),
               sold_g = sold_g + v_combo_item.reserved_g,
               updated_at = now()
         where product_id = v_combo_item.component_product_id;

        perform public.consume_inventory_fifo(
          v_combo_item.component_product_id, v_combo_item.reserved_g, false, 'sale_online',
          'order', v_order.id, v_order.order_number, v_actor
        );
      end loop;
    end if;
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

  if v_res.coupon_id is not null and v_res.discount_paise > 0 then
    insert into public.coupon_redemptions
      (coupon_id, order_id, customer_profile_id, discount_paise)
    values
      (v_res.coupon_id, v_order.id, v_res.customer_profile_id, v_res.discount_paise)
    on conflict (order_id) do nothing;

    update public.coupons
       set used_count = used_count + 1
     where id = v_res.coupon_id;
  end if;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    v_order.id, 'order_confirmed', null, 'confirmed', v_actor,
    jsonb_build_object(
      'reservation_id', p_reservation_id,
      'source', p_source,
      'total_paise', v_order.total_paise,
      'payment_provider', p_payment_provider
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
