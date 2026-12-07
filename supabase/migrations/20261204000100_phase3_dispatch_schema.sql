-- Annai Fish World · Phase 3 schema — dispatch, rider assignment, live GPS,
-- delivery verification and COD settlement.
--
-- Deliberately does NOT touch public.order_status. The "Packed"/"Assigned"
-- steps the ops brief asks for are derived, not new states:
--   Preparing       = status = 'preparing'
--   Packed          = status = 'ready_for_dispatch' and rider_profile_id is null
--   Assigned        = status = 'ready_for_dispatch' and rider_profile_id is not null
--   Out for Delivery = status = 'dispatched'
--   Delivered       = status = 'delivered'
-- This keeps the existing transition graph in admin_update_order_status (and
-- every test that exercises it) untouched by this migration; only the
-- functions migration tightens the dispatched -> delivered step itself.
--
-- rider_locations is ONE ROW PER RIDER, overwritten on every ping — there is
-- no location history table. That is a deliberate reading of "minimize GPS
-- history retention", not an oversight.
--
-- Failed-delivery disposition of perishable stock never reuses cancel_order()
-- — see the functions migration's write_off_delivered_stock().

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.rider_assignment_status as enum (
  'suggested', 'confirmed', 'reassigned', 'cancelled'
);

create type public.cod_settlement_status as enum ('pending', 'settled');

-- ---------------------------------------------------------------------------
-- COD settlements (created before the orders.cod_settlement_id FK below)
-- ---------------------------------------------------------------------------

create table public.cod_settlements (
  id uuid primary key default gen_random_uuid(),
  rider_profile_id uuid not null references public.delivery_personnel (profile_id) on delete restrict,
  expected_total_paise integer not null default 0,
  collected_total_paise integer not null default 0,
  order_count integer not null default 0,
  status public.cod_settlement_status not null default 'pending',
  settled_at timestamptz,
  settled_by uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  constraint cod_settlements_amounts_non_negative check (
    expected_total_paise >= 0 and collected_total_paise >= 0 and order_count >= 0
  )
);

create index cod_settlements_rider_idx on public.cod_settlements (rider_profile_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Orders — assignment pointer + COD collection, no new enum values
-- ---------------------------------------------------------------------------

alter table public.orders
  add column rider_profile_id uuid references public.delivery_personnel (profile_id) on delete set null,
  add column rider_assigned_at timestamptz,
  add column delivery_sequence integer,
  add column packing_checklist jsonb not null default '{}'::jsonb,
  -- Set exactly once, by rider_confirm_delivery / admin_force_confirm_delivery.
  -- May be LESS than total_paise — a partial collection is recorded as-is,
  -- never silently rounded up to "paid in full".
  add column cod_collected_paise integer,
  add column cod_settlement_id uuid references public.cod_settlements (id) on delete set null,
  add constraint orders_cod_collected_non_negative
    check (cod_collected_paise is null or cod_collected_paise >= 0);

create index orders_rider_slot_idx on public.orders (rider_profile_id, slot_id, status);
create index orders_cod_outstanding_idx on public.orders (rider_profile_id, cod_settlement_id)
  where cod_collected_paise is not null;

-- ---------------------------------------------------------------------------
-- Assignment history (append-only; orders.rider_profile_id is the live pointer)
-- ---------------------------------------------------------------------------

create table public.order_rider_assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  rider_profile_id uuid not null references public.delivery_personnel (profile_id) on delete cascade,
  status public.rider_assignment_status not null default 'suggested',
  distance_m integer,
  sequence_no integer,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text
);

create index order_rider_assignments_order_idx on public.order_rider_assignments (order_id, created_at desc);
create index order_rider_assignments_rider_idx on public.order_rider_assignments (rider_profile_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Live rider location — single row per rider, no history
-- ---------------------------------------------------------------------------

create table public.rider_locations (
  rider_profile_id uuid primary key references public.delivery_personnel (profile_id) on delete cascade,
  location extensions.geography(Point, 4326) not null,
  accuracy_m real,
  heading real,
  speed_mps real,
  -- The order a customer is allowed to see this position for. Cleared on
  -- delivery completion, failed-delivery handling and reassignment so a
  -- finished or reassigned-away delivery never keeps exposing a position.
  active_order_id uuid references public.orders (id) on delete set null,
  recorded_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index rider_locations_active_order_idx on public.rider_locations (active_order_id);

-- ---------------------------------------------------------------------------
-- Delivery attempts — one row per attempt, successful or failed
-- ---------------------------------------------------------------------------

create table public.delivery_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  rider_profile_id uuid references public.delivery_personnel (profile_id) on delete set null,
  outcome text not null check (outcome in ('delivered', 'failed')),
  failure_reason text,
  cash_collected_paise integer check (cash_collected_paise is null or cash_collected_paise >= 0),
  delivered_at_location extensions.geography(Point, 4326),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

create index delivery_attempts_order_idx on public.delivery_attempts (order_id, created_at desc);
create index delivery_attempts_rider_idx on public.delivery_attempts (rider_profile_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Push notification device tokens (optional FCM — inert without credentials)
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  -- Defaults to the caller's own id so the client can upsert a device token
  -- with no RPC: push_subscriptions_all_own already restricts profile_id to
  -- auth.uid() either way, this default just saves every caller from having
  -- to look that id up before inserting.
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text,
  created_at timestamptz not null default now()
);

create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

-- ---------------------------------------------------------------------------
-- Admin view: per-rider cash currently held but not yet handed over
--
-- Ordinary view (invoker semantics, like every view in this project except
-- the deliberately-public v_variant_availability) — RLS on orders/
-- delivery_personnel still applies to whoever queries it, so a rider sees
-- only their own row and an admin sees every row, with no extra filtering
-- needed here.
-- ---------------------------------------------------------------------------

create view public.v_rider_cash_balance as
  select
    dp.profile_id as rider_profile_id,
    dp.code as rider_code,
    coalesce(sum(o.cod_collected_paise) filter (where o.cod_settlement_id is null), 0)::integer
      as uncollected_cash_paise,
    coalesce(sum(o.total_paise) filter (
      where o.status = 'delivered' and o.cod_collected_paise is null and o.payment_status <> 'paid'
    ), 0)::integer as pending_collection_paise,
    count(o.id) filter (where o.cod_collected_paise is not null and o.cod_settlement_id is null)::integer
      as unsettled_order_count
  from public.delivery_personnel dp
  left join public.orders o on o.rider_profile_id = dp.profile_id
  group by dp.profile_id, dp.code;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.order_rider_assignments enable row level security;
alter table public.rider_locations         enable row level security;
alter table public.delivery_attempts       enable row level security;
alter table public.cod_settlements         enable row level security;
alter table public.push_subscriptions      enable row level security;

-- Orders / order_items / order_events: a rider now also sees what is
-- currently assigned to them. Policies are dropped and recreated rather than
-- altered — Postgres has no ALTER POLICY ... USING.
drop policy orders_select_own_or_admin on public.orders;
create policy orders_select_own_or_admin on public.orders
  for select to authenticated
  using (
    public.is_admin()
    or (customer_profile_id is not null and customer_profile_id = auth.uid())
    or (public.is_delivery() and rider_profile_id = auth.uid())
  );

drop policy order_items_select_own_or_admin on public.order_items;
create policy order_items_select_own_or_admin on public.order_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (
          o.customer_profile_id = auth.uid()
          or (public.is_delivery() and o.rider_profile_id = auth.uid())
        )
    )
  );

drop policy order_events_select_own_or_admin on public.order_events;
create policy order_events_select_own_or_admin on public.order_events
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_events.order_id
        and (
          o.customer_profile_id = auth.uid()
          or (public.is_delivery() and o.rider_profile_id = auth.uid())
        )
    )
  );

-- Assignment history: admin full read; a rider reads only their own rows.
create policy order_rider_assignments_select_self_or_admin on public.order_rider_assignments
  for select to authenticated
  using (public.is_admin() or rider_profile_id = auth.uid());

-- No INSERT/UPDATE/DELETE policy anywhere on this table — written only by
-- admin_assign_rider.
revoke insert, update, delete on public.order_rider_assignments from anon, authenticated;

-- Live location: admin sees everyone; a rider sees their own row; a customer
-- sees a row only while it is the one actively pointing at their own
-- dispatched order. Writes are RPC-only (ping_rider_location).
create policy rider_locations_select_self_admin_or_tracking_customer on public.rider_locations
  for select to authenticated
  using (
    public.is_admin()
    or rider_profile_id = auth.uid()
    or exists (
      select 1 from public.orders o
      where o.id = rider_locations.active_order_id
        and o.customer_profile_id = auth.uid()
        and o.status = 'dispatched'
    )
  );

revoke insert, update, delete on public.rider_locations from anon, authenticated;

-- Delivery attempts: admin full read; rider reads their own attempts.
create policy delivery_attempts_select_self_or_admin on public.delivery_attempts
  for select to authenticated
  using (public.is_admin() or rider_profile_id = auth.uid());

revoke insert, update, delete on public.delivery_attempts from anon, authenticated;

-- COD settlements: admin full read/write; rider reads their own settlements.
create policy cod_settlements_select_self_or_admin on public.cod_settlements
  for select to authenticated
  using (public.is_admin() or rider_profile_id = auth.uid());

revoke insert, update, delete on public.cod_settlements from anon, authenticated;

-- Push subscriptions: ordinary own-row table, same shape as customer_addresses.
create policy push_subscriptions_all_own on public.push_subscriptions
  for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

grant select on public.v_rider_cash_balance to authenticated;

-- ---------------------------------------------------------------------------
-- Plain lat/lng projection of rider_locations for client consumption
--
-- PostgREST returns a geography column as an opaque encoding; this view does
-- the ST_Y/ST_X unpacking once so no client code has to. Ordinary (invoker)
-- view — the same RLS policy on rider_locations above still applies to
-- whoever queries it.
--
-- Functions are schema-qualified (extensions.st_y/extensions.st_x), not just
-- the geometry cast. A view's defining query is fully resolved at CREATE
-- time against whatever search_path the connection applying the migration
-- happens to have — there is no per-view SET search_path the way a function
-- gets one. Every PostGIS call elsewhere in this codebase lives inside a
-- `language sql`/`plpgsql` function with `set search_path = pg_catalog,
-- public, extensions` pinned on the function itself, so it is only ever
-- resolved at call time using that pinned path and is unaffected by this —
-- this view is the sole exception, and is the reason an unqualified
-- `st_y`/`st_x` call here is unsafe to run against a connection whose
-- default search_path omits `extensions` (observed on a hosted Supabase
-- project; the local CLI stack's default search_path happens to include it,
-- which is why this passed every local `db reset` without ever surfacing
-- the gap).
-- ---------------------------------------------------------------------------

create view public.v_rider_location_points as
  select
    rider_profile_id,
    extensions.st_y(location::extensions.geometry) as lat,
    extensions.st_x(location::extensions.geometry) as lng,
    accuracy_m, heading, speed_mps, active_order_id, recorded_at, updated_at
  from public.rider_locations;

grant select on public.v_rider_location_points to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime — add rider_locations narrowly, same one-table-at-a-time approach
-- Phase 2 used for orders. RLS still applies to what each subscriber receives.
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.rider_locations;
