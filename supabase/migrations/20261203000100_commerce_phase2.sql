-- Annai Fish World · Phase 2 commerce additions
--
-- Coupons, order cancellation with inventory/slot restoration, and a configurable
-- per-customer cap on outstanding Cash-on-Delivery orders (basic abuse prevention —
-- Phase 2 has no payment gateway to fall back on, so this is the only backstop).
--
-- Extends reserve_checkout / confirm_reservation in place via CREATE OR REPLACE —
-- this is the documented pattern for evolving a function's behaviour without
-- touching the migration that first shipped it (see CLAUDE.md, "Migrations are
-- append-only"). No existing caller breaks: every call site uses named RPC
-- parameters, and the new ones default to null/false.

create type public.coupon_discount_type as enum ('percent', 'fixed');

-- ---------------------------------------------------------------------------
-- Coupons
-- ---------------------------------------------------------------------------

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type public.coupon_discount_type not null,
  -- Percent: 1-100. Fixed: paise.
  value integer not null,
  -- Caps a percent discount in rupee terms. Ignored for 'fixed'.
  max_discount_paise integer,
  min_order_paise integer not null default 0,
  usage_limit_total integer,
  usage_limit_per_customer integer not null default 1,
  used_count integer not null default 0,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint coupons_code_format check (code ~ '^[A-Z0-9]{3,20}$'),
  constraint coupons_value_positive check (value > 0),
  constraint coupons_percent_range
    check (discount_type <> 'percent' or value <= 100),
  constraint coupons_min_order_non_negative check (min_order_paise >= 0),
  constraint coupons_usage_limit_per_customer_positive check (usage_limit_per_customer > 0),
  constraint coupons_used_count_non_negative check (used_count >= 0),
  constraint coupons_validity_window
    check (valid_until is null or valid_until > valid_from)
);

create index coupons_active_idx on public.coupons (is_active) where is_active;

create trigger coupons_set_updated_at
  before update on public.coupons
  for each row execute function public.set_updated_at();

create trigger coupons_audit
  after insert or update or delete on public.coupons
  for each row execute function public.audit_row_change();

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  customer_profile_id uuid references public.profiles (id) on delete set null,
  discount_paise integer not null,

  created_at timestamptz not null default now(),

  constraint coupon_redemptions_discount_positive check (discount_paise > 0),
  -- One redemption per order: a retried confirm must not double-count usage.
  unique (order_id)
);

create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id);
create index coupon_redemptions_customer_idx
  on public.coupon_redemptions (customer_profile_id, coupon_id);

-- ---------------------------------------------------------------------------
-- checkout_reservations / orders — carry the coupon through the funnel
-- ---------------------------------------------------------------------------

alter table public.checkout_reservations
  add column coupon_id uuid references public.coupons (id) on delete set null,
  add column coupon_code text,
  add column discount_paise integer not null default 0;

alter table public.checkout_reservations
  add constraint checkout_reservations_discount_non_negative check (discount_paise >= 0);

alter table public.checkout_reservations drop constraint checkout_reservations_amounts_non_negative;
alter table public.checkout_reservations add constraint checkout_reservations_amounts_non_negative check (
  subtotal_paise >= 0 and delivery_fee_paise >= 0 and total_paise >= 0
);

alter table public.orders
  add column coupon_id uuid references public.coupons (id) on delete set null,
  add column coupon_code text;

-- ---------------------------------------------------------------------------
-- Coupon validation — read-only, callable mid-cart (before a reservation exists)
-- so the UI can show the discount immediately.
-- ---------------------------------------------------------------------------

create or replace function public.validate_coupon(
  p_code text,
  p_subtotal_paise integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_coupon public.coupons;
  v_actor uuid := auth.uid();
  v_redeemed integer;
  v_discount integer;
begin
  if p_code is null or length(trim(p_code)) = 0 then
    return jsonb_build_object('valid', false, 'message', 'Enter a coupon code');
  end if;

  select * into v_coupon
  from public.coupons
  where code = upper(trim(p_code));

  if not found or not v_coupon.is_active then
    return jsonb_build_object('valid', false, 'message', 'This coupon code is not valid');
  end if;

  if now() < v_coupon.valid_from or (v_coupon.valid_until is not null and now() > v_coupon.valid_until) then
    return jsonb_build_object('valid', false, 'message', 'This coupon has expired');
  end if;

  if v_coupon.usage_limit_total is not null and v_coupon.used_count >= v_coupon.usage_limit_total then
    return jsonb_build_object('valid', false, 'message', 'This coupon has been fully redeemed');
  end if;

  if coalesce(p_subtotal_paise, 0) < v_coupon.min_order_paise then
    return jsonb_build_object(
      'valid', false,
      'message', 'Minimum order for this coupon is ' ||
        to_char(v_coupon.min_order_paise / 100.0, 'FM999999990.00')
    );
  end if;

  if v_actor is not null then
    select count(*) into v_redeemed
    from public.coupon_redemptions
    where coupon_id = v_coupon.id and customer_profile_id = v_actor;

    if v_redeemed >= v_coupon.usage_limit_per_customer then
      return jsonb_build_object('valid', false, 'message', 'You have already used this coupon');
    end if;
  end if;

  v_discount := case
    when v_coupon.discount_type = 'percent' then
      floor(p_subtotal_paise * v_coupon.value / 100.0)::integer
    else
      v_coupon.value
  end;

  if v_coupon.discount_type = 'percent' and v_coupon.max_discount_paise is not null then
    v_discount := least(v_discount, v_coupon.max_discount_paise);
  end if;

  v_discount := least(v_discount, p_subtotal_paise);

  return jsonb_build_object(
    'valid', true,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'discount_paise', v_discount,
    'description', v_coupon.description
  );
end;
$$;

revoke all on function public.validate_coupon(text, integer) from public, anon;
grant execute on function public.validate_coupon(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- reserve_checkout — now coupon-aware
--
-- CREATE OR REPLACE only replaces a function with an IDENTICAL parameter list;
-- adding p_coupon_code changes the signature, so without this DROP the old
-- 5-argument version keeps existing alongside the new 6-argument one. PostgREST
-- then can't choose between them for a call that omits p_coupon_code (PGRST203,
-- "Could not choose the best candidate function") — this is why.
-- ---------------------------------------------------------------------------

drop function if exists public.reserve_checkout(text, uuid, uuid, jsonb, integer);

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
  v_coupon jsonb;
  v_discount integer := 0;
  v_coupon_id uuid;
  v_coupon_code text;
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

  update public.checkout_reservations
     set subtotal_paise = v_subtotal,
         delivery_fee_paise = v_zone.delivery_fee_paise,
         discount_paise = v_discount,
         coupon_id = v_coupon_id,
         coupon_code = v_coupon_code,
         total_paise = v_subtotal + v_zone.delivery_fee_paise - v_discount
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

-- ---------------------------------------------------------------------------
-- confirm_reservation — carries the discount/coupon into the order, records
-- redemption, and caps outstanding unpaid COD orders per customer.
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

-- ---------------------------------------------------------------------------
-- Cancellation — restores stock and slot capacity exactly like an expiry does
--
-- A customer may self-cancel only while the order is still 'confirmed' (the
-- kitchen hasn't started). Once it moves to 'preparing' or later, only an admin
-- can cancel — this is the "authorized cancellation" the admin portal performs.
-- ---------------------------------------------------------------------------

create or replace function public.cancel_order(
  p_order_id uuid,
  p_reason text default null
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_item record;
  v_is_admin boolean := public.is_admin();
  v_actor uuid := auth.uid();
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if not (v_is_admin or v_order.customer_profile_id = v_actor) then
    raise exception 'Not authorised to cancel this order' using errcode = '42501';
  end if;

  if v_order.status = 'cancelled' then
    return v_order;
  end if;

  if v_order.status in ('dispatched', 'delivered') then
    raise exception 'This order has already been dispatched — contact the store directly'
      using errcode = '22023';
  end if;

  if not v_is_admin and v_order.status <> 'confirmed' then
    raise exception 'This order is already being prepared — contact the store to cancel it'
      using errcode = '22023';
  end if;

  -- Slot before stock — the established lock order.
  if v_order.slot_id is not null then
    update public.delivery_slots
       set booked_count = greatest(0, booked_count - 1)
     where id = v_order.slot_id;
  end if;

  for v_item in
    select product_id, consumed_g
    from public.order_items
    where order_id = p_order_id
    order by product_id
  loop
    update public.product_stock
       set available_g = available_g + v_item.consumed_g,
           sold_g = greatest(0, sold_g - v_item.consumed_g),
           updated_at = now()
     where product_id = v_item.product_id;

    insert into public.stock_movements
      (product_id, movement_type, qty_g, reference_type, reference_id, note, created_by)
    values
      (v_item.product_id, 'adjustment', v_item.consumed_g,
       'order', p_order_id, coalesce(p_reason, 'Order cancelled'), v_actor);
  end loop;

  update public.orders
     set status = 'cancelled',
         payment_status = case
           when payment_status = 'paid' then 'refunded'::public.payment_status
           else payment_status
         end,
         cancellation_reason = p_reason,
         cancelled_at = now()
   where id = p_order_id
  returning * into v_order;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id, metadata)
  values (
    p_order_id, 'order_cancelled', 'confirmed', 'cancelled', v_actor,
    jsonb_build_object('reason', p_reason, 'by_admin', v_is_admin)
  );

  return v_order;
end;
$$;

revoke all on function public.cancel_order(uuid, text) from public, anon;
grant execute on function public.cancel_order(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Customer address book — resolves zone_id server-side so a client can never
-- fake "this address is inside a cheaper zone." Mirrors admin_update_store_profile's
-- scalar-lat/lng-in, geography-out shape, for the same PostgREST reason.
-- ---------------------------------------------------------------------------

create or replace function public.save_customer_address(
  p_recipient_name text,
  p_recipient_phone text,
  p_line1 text,
  p_city text,
  p_pincode text,
  p_lat double precision,
  p_lng double precision,
  p_id uuid default null,
  p_label text default 'Home',
  p_line2 text default null,
  p_landmark text default null,
  p_is_default boolean default false
)
returns public.customer_addresses
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_row public.customer_addresses;
  v_actor uuid := auth.uid();
  v_location extensions.geography(Point, 4326);
  v_zone_id uuid;
begin
  if v_actor is null then
    raise exception 'Sign in to save an address' using errcode = '42501';
  end if;

  v_location := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  select id into v_zone_id from public.resolve_delivery_zone(p_lat, p_lng);

  if p_id is null then
    insert into public.customer_addresses (
      profile_id, label, recipient_name, recipient_phone,
      line1, line2, landmark, city, pincode, location, zone_id, is_default
    )
    values (
      v_actor, p_label, trim(p_recipient_name), p_recipient_phone,
      p_line1, p_line2, p_landmark, p_city, p_pincode, v_location, v_zone_id, p_is_default
    )
    returning * into v_row;
  else
    update public.customer_addresses
       set label = p_label,
           recipient_name = trim(p_recipient_name),
           recipient_phone = p_recipient_phone,
           line1 = p_line1,
           line2 = p_line2,
           landmark = p_landmark,
           city = p_city,
           pincode = p_pincode,
           location = v_location,
           zone_id = v_zone_id,
           is_default = p_is_default
     where id = p_id and profile_id = v_actor
    returning * into v_row;

    if v_row.id is null then
      raise exception 'Address not found' using errcode = 'P0002';
    end if;
  end if;

  return v_row;
end;
$$;

revoke all on function public.save_customer_address(
  text, text, text, text, text, double precision, double precision,
  uuid, text, text, text, boolean
) from public, anon;
grant execute on function public.save_customer_address(
  text, text, text, text, text, double precision, double precision,
  uuid, text, text, text, boolean
) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin order status progression (confirmed → preparing → ready_for_dispatch →
-- dispatched → delivered). Cancellation goes through cancel_order, not here.
-- Marking 'delivered' on an unpaid order is how a COD cash collection is
-- recorded — there is no separate "mark paid" action in Phase 2.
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
    when 'pending_payment'   then p_status = 'confirmed'
    when 'confirmed'         then p_status = 'preparing'
    when 'preparing'         then p_status = 'ready_for_dispatch'
    when 'ready_for_dispatch' then p_status = 'dispatched'
    when 'dispatched'        then p_status = 'delivered'
    else false
  end;

  if not v_allowed then
    raise exception 'Cannot move an order from % to %', v_from, p_status
      using errcode = '22023';
  end if;

  update public.orders
     set status = p_status,
         dispatched_at = case when p_status = 'dispatched' then now() else dispatched_at end,
         delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
         -- Cash changes hands at delivery: that is when a COD order's payment
         -- is actually collected.
         payment_status = case
           when p_status = 'delivered' and payment_status = 'unpaid' then 'paid'::public.payment_status
           else payment_status
         end
   where id = p_order_id
  returning * into v_order;

  insert into public.order_events
    (order_id, event_type, from_status, to_status, actor_profile_id)
  values (p_order_id, 'status_changed', v_from, p_status, auth.uid());

  return v_order;
end;
$$;

revoke all on function public.admin_update_order_status(uuid, public.order_status) from public, anon;
grant execute on function public.admin_update_order_status(uuid, public.order_status) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS — coupons stay admin-only (validate_coupon is the only read path for a
-- customer; it returns a computed result, never the row)
-- ---------------------------------------------------------------------------

alter table public.coupons             enable row level security;
alter table public.coupon_redemptions  enable row level security;

create policy coupons_all_admin on public.coupons
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy coupon_redemptions_select_own_or_admin on public.coupon_redemptions
  for select to authenticated
  using (public.is_admin() or customer_profile_id = auth.uid());

-- coupon_redemptions is written only by confirm_reservation (SECURITY DEFINER);
-- no client-facing write policy, matching the pattern used for stock/slots.

-- ---------------------------------------------------------------------------
-- Realtime — admin order inbox subscribes to new/updated orders
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.orders;

-- ---------------------------------------------------------------------------
-- Default business setting for the COD cap, editable from Admin → Settings → Rules
-- ---------------------------------------------------------------------------

insert into public.business_settings (key, value, description)
values (
  'max_outstanding_cod_orders', '3'::jsonb,
  'Maximum unpaid Cash-on-Delivery orders a customer may have in flight at once.'
)
on conflict (key) do nothing;
