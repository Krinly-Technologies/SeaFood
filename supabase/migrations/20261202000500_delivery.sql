-- Annai Fish World · Delivery zones, slot engine, riders
--
-- Capacity model, deliberately:
--
--   delivery_slots.capacity_orders is STORE-WIDE for that date+window. Rider capacity
--   and kitchen prep capacity both feed this one number. Zones do NOT each get their
--   own slice of rider capacity — a zone may optionally impose a lower ceiling on its
--   own share (delivery_zones.max_orders_per_slot), but it can never reserve capacity
--   that another zone is then also allowed to spend.
--
--   The CHECK on (reserved_count + booked_count <= capacity_orders) is what actually
--   prevents overbooking. The RPC takes a FOR UPDATE lock on the slot row; the
--   constraint is the backstop if any other write path is ever added.

-- Single-row table: one physical fulfilment store in Phase 1.
create table public.store_profile (
  id boolean primary key default true,
  name text not null default 'Annai Fish World',
  address_line text,
  city text not null default 'Chennai',
  pincode text,
  contact_phone text,
  location extensions.geography(Point, 4326),
  -- Minutes the shop needs between order confirmation and the start of a slot.
  prep_lead_minutes integer not null default 60,
  -- Ceiling on orders the shop itself can prepare per slot, independent of riders.
  prep_capacity_per_slot integer not null default 20,
  updated_at timestamptz not null default now(),

  constraint store_profile_singleton check (id),
  constraint store_profile_prep_lead_non_negative check (prep_lead_minutes >= 0),
  constraint store_profile_prep_capacity_positive check (prep_capacity_per_slot > 0)
);

create trigger store_profile_set_updated_at
  before update on public.store_profile
  for each row execute function public.set_updated_at();

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  -- Serviceability is either a drawn polygon or a radius around a point.
  -- No map provider is required to evaluate either.
  boundary extensions.geography(MultiPolygon, 4326),
  center extensions.geography(Point, 4326),
  radius_m integer,
  delivery_fee_paise integer not null default 0,
  min_order_paise integer not null default 0,
  -- Optional per-zone ceiling within a slot's store-wide capacity. NULL = no extra cap.
  max_orders_per_slot integer,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint delivery_zones_geometry_present check (
    boundary is not null
    or (center is not null and radius_m is not null and radius_m > 0)
  ),
  constraint delivery_zones_fee_non_negative check (delivery_fee_paise >= 0),
  constraint delivery_zones_min_order_non_negative check (min_order_paise >= 0),
  constraint delivery_zones_max_orders_positive
    check (max_orders_per_slot is null or max_orders_per_slot > 0)
);

comment on column public.delivery_zones.max_orders_per_slot is
  'Optional ceiling on this zone''s share of a slot. Not an independent allocation of rider capacity.';

create index delivery_zones_boundary_idx on public.delivery_zones using gist (boundary);
create index delivery_zones_center_idx on public.delivery_zones using gist (center);
create index delivery_zones_active_idx on public.delivery_zones (sort_order) where is_active;

create trigger delivery_zones_set_updated_at
  before update on public.delivery_zones
  for each row execute function public.set_updated_at();

-- Cached zone resolution for an address. Recomputed on write; the authoritative
-- check always re-runs at checkout.
alter table public.customer_addresses
  add column zone_id uuid references public.delivery_zones (id) on delete set null;

create index customer_addresses_zone_idx on public.customer_addresses (zone_id);

-- Recurring windows the shop offers, e.g. "7 AM–9 AM on weekdays".
-- Seed data supplies examples; nothing here is hardcoded in logic.
create table public.delivery_slot_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_time time not null,
  end_time time not null,
  -- ISO-ish day numbers, 0 = Sunday .. 6 = Saturday.
  days_of_week smallint[] not null,
  capacity_orders integer not null default 10,
  -- How long before the window starts bookings close.
  cutoff_minutes_before_start integer not null default 120,
  -- How many days ahead customers may book this window.
  advance_booking_days integer not null default 3,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint delivery_slot_templates_window_ordered check (end_time > start_time),
  constraint delivery_slot_templates_capacity_positive check (capacity_orders > 0),
  constraint delivery_slot_templates_cutoff_non_negative
    check (cutoff_minutes_before_start >= 0),
  constraint delivery_slot_templates_advance_positive check (advance_booking_days > 0),
  constraint delivery_slot_templates_days_valid check (
    array_length(days_of_week, 1) between 1 and 7
    and days_of_week <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  )
);

create index delivery_slot_templates_active_idx
  on public.delivery_slot_templates (sort_order)
  where is_active;

-- Date-specific materialised slots. Generated from templates on demand.
create table public.delivery_slots (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references public.delivery_slot_templates (id) on delete set null,
  slot_date date not null,
  start_time time not null,
  end_time time not null,
  -- Store-wide capacity for this window. Admin may override a future slot.
  capacity_orders integer not null,
  -- Snapshotted from the template at generation time, so editing a template never
  -- retroactively reopens or closes slots that already exist.
  cutoff_minutes_before_start integer not null default 120,
  -- Held by unexpired checkout reservations.
  reserved_count integer not null default 0,
  -- Confirmed orders.
  booked_count integer not null default 0,
  is_blocked boolean not null default false,
  block_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint delivery_slots_window_ordered check (end_time > start_time),
  constraint delivery_slots_capacity_positive check (capacity_orders > 0),
  constraint delivery_slots_cutoff_non_negative check (cutoff_minutes_before_start >= 0),
  constraint delivery_slots_reserved_non_negative check (reserved_count >= 0),
  constraint delivery_slots_booked_non_negative check (booked_count >= 0),
  -- The overbooking guard. A capacity override that would strand existing
  -- reservations or orders fails here rather than silently overselling.
  constraint delivery_slots_within_capacity
    check (reserved_count + booked_count <= capacity_orders),

  unique (slot_date, start_time, end_time)
);

comment on constraint delivery_slots_within_capacity on public.delivery_slots is
  'Prevents overbooking and unsafe capacity reductions.';

create index delivery_slots_date_idx on public.delivery_slots (slot_date, start_time);

create index delivery_slots_open_idx
  on public.delivery_slots (slot_date, start_time)
  where not is_blocked;

create trigger delivery_slots_set_updated_at
  before update on public.delivery_slots
  for each row execute function public.set_updated_at();

-- Riders. Accounts are admin-created; there is no public rider registration.
create table public.delivery_personnel (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique,
  vehicle_number text,
  -- Orders this rider can carry per slot.
  slot_order_capacity integer not null default 4,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint delivery_personnel_capacity_positive check (slot_order_capacity > 0),
  constraint delivery_personnel_code_format check (code ~ '^[A-Z0-9]{2,12}$')
);

create index delivery_personnel_active_idx on public.delivery_personnel (is_active);

create trigger delivery_personnel_set_updated_at
  before update on public.delivery_personnel
  for each row execute function public.set_updated_at();

-- Per-date rider roster. Absence of a row means the rider is available by default.
create table public.rider_availability (
  id uuid primary key default gen_random_uuid(),
  rider_profile_id uuid not null
    references public.delivery_personnel (profile_id) on delete cascade,
  available_date date not null,
  is_available boolean not null default true,
  -- Optional per-date override of slot_order_capacity.
  slot_order_capacity integer,
  note text,
  created_at timestamptz not null default now(),

  constraint rider_availability_capacity_positive
    check (slot_order_capacity is null or slot_order_capacity > 0),
  unique (rider_profile_id, available_date)
);

create index rider_availability_date_idx
  on public.rider_availability (available_date);

-- Weekly opening hours. 0 = Sunday.
create table public.store_hours (
  day_of_week smallint primary key,
  open_time time,
  close_time time,
  is_closed boolean not null default false,

  constraint store_hours_day_valid check (day_of_week between 0 and 6),
  constraint store_hours_window_ordered check (
    is_closed
    or (open_time is not null and close_time is not null and close_time > open_time)
  )
);

-- Business holidays and ad-hoc closures.
create table public.store_closures (
  closure_date date primary key,
  reason text,
  created_at timestamptz not null default now()
);
