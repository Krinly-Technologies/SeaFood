-- Annai Fish World · Commerce foundation
--
-- Orders snapshot everything they depend on — product names, prices, cut, zone fee,
-- slot window, address. Editing a product or changing today's price can never alter
-- what a past order says it was, which is the point.
--
-- Razorpay itself lands in Phase 2. The reservation → order → payment record path
-- exists and is tested now.

create sequence public.order_number_seq;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default (
    'AFW-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYYMMDD')
          || '-' || lpad(nextval('public.order_number_seq')::text, 5, '0')
  ),
  source public.order_source not null default 'online',
  -- NULL for a counter/phone order taken for someone without an account.
  customer_profile_id uuid references public.profiles (id) on delete set null,
  status public.order_status not null default 'pending_payment',
  payment_status public.payment_status not null default 'unpaid',

  -- Delivery contact + address, snapshotted at placement.
  recipient_name text not null,
  recipient_phone text not null,
  address_line1 text,
  address_line2 text,
  landmark text,
  city text,
  pincode text,
  delivery_location extensions.geography(Point, 4326),

  -- Zone snapshot.
  zone_id uuid references public.delivery_zones (id) on delete set null,
  zone_name text,

  -- Slot snapshot. NULL only for counter orders with no delivery.
  slot_id uuid references public.delivery_slots (id) on delete set null,
  slot_date date,
  slot_start_time time,
  slot_end_time time,

  subtotal_paise integer not null default 0,
  delivery_fee_paise integer not null default 0,
  discount_paise integer not null default 0,
  total_paise integer not null default 0,

  customer_note text,
  internal_note text,
  cancellation_reason text,

  created_by uuid references public.profiles (id) on delete set null,
  placed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),

  constraint orders_amounts_non_negative check (
    subtotal_paise >= 0
    and delivery_fee_paise >= 0
    and discount_paise >= 0
    and total_paise >= 0
  ),
  constraint orders_total_consistent
    check (total_paise = subtotal_paise + delivery_fee_paise - discount_paise),
  constraint orders_recipient_phone_format check (recipient_phone ~ '^\+?[0-9]{10,15}$'),
  -- A slot reference must carry its snapshot with it.
  constraint orders_slot_snapshot_complete check (
    slot_id is null
    or (slot_date is not null and slot_start_time is not null and slot_end_time is not null)
  )
);

create index orders_customer_idx on public.orders (customer_profile_id, placed_at desc);
create index orders_status_idx on public.orders (status, placed_at desc);
create index orders_slot_idx on public.orders (slot_id);
-- Dispatch board: orders for a given delivery date and window.
create index orders_fulfilment_idx on public.orders (slot_date, slot_start_time, status);
create index orders_zone_slot_idx on public.orders (zone_id, slot_id);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  -- RESTRICT: a product with order history cannot be hard-deleted, only deactivated.
  product_id uuid not null references public.products (id) on delete restrict,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  cutting_option_id uuid references public.cutting_options (id) on delete restrict,

  -- Immutable snapshots.
  product_name_en text not null,
  product_name_ta text,
  variant_label text not null,
  cutting_name text,
  pack_weight_g integer not null,
  unit_price_paise integer not null,
  cleaning_charge_paise integer not null default 0,
  cutting_charge_paise integer not null default 0,

  quantity integer not null,
  line_total_paise integer not null,
  -- Raw grams this line drew from shared product stock.
  consumed_g integer not null,

  created_at timestamptz not null default now(),

  constraint order_items_quantity_positive check (quantity > 0),
  constraint order_items_pack_weight_positive check (pack_weight_g > 0),
  constraint order_items_price_positive check (unit_price_paise > 0),
  constraint order_items_charges_non_negative
    check (cleaning_charge_paise >= 0 and cutting_charge_paise >= 0),
  constraint order_items_line_total_consistent check (
    line_total_paise =
      (unit_price_paise + cleaning_charge_paise + cutting_charge_paise) * quantity
  ),
  constraint order_items_consumed_consistent check (consumed_g = pack_weight_g * quantity),

  -- The database rejects a cut the product does not offer. MATCH SIMPLE means the
  -- check is skipped when cutting_option_id is NULL (no cut requested), which is intended.
  constraint order_items_cutting_option_allowed
    foreign key (product_id, cutting_option_id)
    references public.product_cutting_options (product_id, cutting_option_id)
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

-- Authoritative order status history. Phase 1 writes it; Phase 3 reads it for
-- customer-facing tracking. No duplicate notification tables.
create table public.order_events (
  id bigserial primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  event_type text not null,
  from_status public.order_status,
  to_status public.order_status,
  actor_profile_id uuid references public.profiles (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),

  constraint order_events_type_not_blank check (length(trim(event_type)) > 0)
);

create index order_events_order_time_idx on public.order_events (order_id, created_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  -- 'razorpay' from Phase 2; 'cash' / 'manual' for counter and phone orders.
  provider text not null default 'manual',
  provider_order_id text,
  provider_payment_id text,
  method text,
  amount_paise integer not null,
  state public.payment_state not null default 'created',
  -- Guards against double-capture on webhook retries.
  idempotency_key text unique,
  failure_reason text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint payments_amount_positive check (amount_paise > 0)
);

create index payments_order_idx on public.payments (order_id);
create unique index payments_provider_payment_idx
  on public.payments (provider, provider_payment_id)
  where provider_payment_id is not null;

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  amount_paise integer not null,
  status public.refund_status not null default 'pending',
  reason text,
  provider_refund_id text,
  idempotency_key text unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint refunds_amount_positive check (amount_paise > 0)
);

create index refunds_order_idx on public.refunds (order_id);

create trigger refunds_set_updated_at
  before update on public.refunds
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Checkout reservations
--
-- A reservation holds both inventory grams and one slot seat for a bounded window.
-- Expiry is handled lazily (see expire_stale_reservations) so correctness never
-- depends on a background worker or a paid cron job.
-- ---------------------------------------------------------------------------

create table public.checkout_reservations (
  id uuid primary key default gen_random_uuid(),
  -- A retried checkout returns the existing reservation instead of double-holding.
  idempotency_key text not null unique,
  customer_profile_id uuid references public.profiles (id) on delete set null,
  slot_id uuid not null references public.delivery_slots (id) on delete restrict,
  zone_id uuid not null references public.delivery_zones (id) on delete restrict,
  status public.reservation_status not null default 'active',
  expires_at timestamptz not null,

  -- Quoted totals, held so the price cannot move between reserve and confirm.
  subtotal_paise integer not null default 0,
  delivery_fee_paise integer not null default 0,
  total_paise integer not null default 0,

  order_id uuid references public.orders (id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  released_at timestamptz,

  constraint checkout_reservations_amounts_non_negative check (
    subtotal_paise >= 0 and delivery_fee_paise >= 0 and total_paise >= 0
  ),
  constraint checkout_reservations_confirmed_has_order
    check (status <> 'confirmed' or order_id is not null)
);

-- Drives the lazy expiry sweep.
create index checkout_reservations_active_expiry_idx
  on public.checkout_reservations (expires_at)
  where status = 'active';

create index checkout_reservations_slot_idx
  on public.checkout_reservations (slot_id)
  where status = 'active';

create index checkout_reservations_customer_idx
  on public.checkout_reservations (customer_profile_id, created_at desc);

create table public.checkout_reservation_items (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null
    references public.checkout_reservations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  cutting_option_id uuid references public.cutting_options (id) on delete restrict,
  quantity integer not null,
  -- Grams held against product_stock.reserved_g.
  reserved_g integer not null,
  unit_price_paise integer not null,
  cleaning_charge_paise integer not null default 0,
  cutting_charge_paise integer not null default 0,
  created_at timestamptz not null default now(),

  constraint checkout_reservation_items_quantity_positive check (quantity > 0),
  constraint checkout_reservation_items_reserved_positive check (reserved_g > 0),
  constraint checkout_reservation_items_price_positive check (unit_price_paise > 0),

  constraint checkout_reservation_items_cutting_option_allowed
    foreign key (product_id, cutting_option_id)
    references public.product_cutting_options (product_id, cutting_option_id),

  -- One line per product+variant+cut, so a duplicated request cannot silently
  -- stack extra holds inside a single reservation.
  unique (reservation_id, variant_id, cutting_option_id)
);

create index checkout_reservation_items_reservation_idx
  on public.checkout_reservation_items (reservation_id);

create index checkout_reservation_items_product_idx
  on public.checkout_reservation_items (product_id);

-- ---------------------------------------------------------------------------
-- Delivery confirmation PIN (foundation only — verified end-to-end in Phase 3)
--
-- Replaces paid SMS OTP. The PIN is generated from a cryptographically secure
-- source, stored only as a bcrypt hash, never selectable by any client role, and
-- verified through a rate-limited SECURITY DEFINER function with attempt caps.
-- ---------------------------------------------------------------------------

create table public.order_delivery_pins (
  order_id uuid primary key references public.orders (id) on delete cascade,
  -- bcrypt hash via pgcrypto. The plaintext PIN is returned exactly once, at issue.
  pin_hash text not null,
  expires_at timestamptz not null,
  attempt_count integer not null default 0,
  locked_until timestamptz,
  confirmed_at timestamptz,
  issued_at timestamptz not null default now(),

  constraint order_delivery_pins_attempts_non_negative check (attempt_count >= 0)
);

comment on table public.order_delivery_pins is
  'Hashed delivery confirmation PINs. No role has SELECT; verification goes through verify_delivery_pin().';
