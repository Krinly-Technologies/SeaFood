-- Annai Fish World · Inventory
--
-- Two-part design:
--
--   product_stock    one row per product, the authoritative running balance and the
--                    single row every stock operation locks. CHECK constraints on it
--                    are what make negative stock and overselling impossible, rather
--                    than application-level checks.
--
--   inventory_batches  what actually arrived, from whom, at what cost. Consumed FIFO
--                    so procurement cost stays attributable for later margin reporting.
--                    Supports partial consumption.
--
--   stock_movements  append-only ledger. Every change to product_stock writes one row.

create table public.product_stock (
  product_id uuid primary key references public.products (id) on delete cascade,
  -- Free to sell.
  available_g integer not null default 0,
  -- Held by an unexpired checkout reservation.
  reserved_g integer not null default 0,
  -- Lifetime sold (online + counter).
  sold_g integer not null default 0,
  -- Lifetime written off.
  wasted_g integer not null default 0,
  updated_at timestamptz not null default now(),

  -- The actual overselling guards.
  constraint product_stock_available_non_negative check (available_g >= 0),
  constraint product_stock_reserved_non_negative check (reserved_g >= 0),
  constraint product_stock_sold_non_negative check (sold_g >= 0),
  constraint product_stock_wasted_non_negative check (wasted_g >= 0)
);

comment on table public.product_stock is
  'Authoritative per-product balance in grams. Locked FOR UPDATE by every stock RPC.';

-- Every product gets a stock row the moment it exists, so stock RPCs never have to
-- branch on "row missing".
create or replace function public.ensure_product_stock()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  insert into public.product_stock (product_id)
  values (new.id)
  on conflict (product_id) do nothing;
  return new;
end;
$$;

create trigger products_ensure_stock
  after insert on public.products
  for each row execute function public.ensure_product_stock();

create table public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  -- Monotonic insertion order. received_at alone is not enough to order by:
  -- two receipts in the same transaction share it exactly, and a uuid tiebreaker
  -- would make FIFO draw-down arbitrary.
  seq bigint generated always as identity,
  product_id uuid not null references public.products (id) on delete restrict,
  -- Business date (IST) this catch was received for.
  business_date date not null default public.business_today(),
  source_name text,
  source_contact text,
  -- Procurement cost per kilogram, in paise. Retained for margin reporting even
  -- after selling prices change.
  procurement_cost_paise_per_kg integer,
  received_qty_g integer not null,
  consumed_qty_g integer not null default 0,
  wasted_qty_g integer not null default 0,
  remaining_g integer generated always as
    (received_qty_g - consumed_qty_g - wasted_qty_g) stored,
  notes text,
  received_by uuid references public.profiles (id) on delete set null,
  received_at timestamptz not null default now(),

  constraint inventory_batches_received_positive check (received_qty_g > 0),
  constraint inventory_batches_consumed_non_negative check (consumed_qty_g >= 0),
  constraint inventory_batches_wasted_non_negative check (wasted_qty_g >= 0),
  -- A batch can never give up more than it received.
  constraint inventory_batches_not_overdrawn
    check (consumed_qty_g + wasted_qty_g <= received_qty_g),
  constraint inventory_batches_cost_non_negative
    check (procurement_cost_paise_per_kg is null or procurement_cost_paise_per_kg >= 0)
);

comment on table public.inventory_batches is
  'Receipts of fresh stock. Drawn down FIFO by received_at.';

create index inventory_batches_product_date_idx
  on public.inventory_batches (product_id, business_date desc);

-- Supports the FIFO draw-down scan.
create index inventory_batches_fifo_idx
  on public.inventory_batches (product_id, received_at, seq)
  where remaining_g > 0;

create table public.stock_movements (
  id bigserial primary key,
  product_id uuid not null references public.products (id) on delete restrict,
  batch_id uuid references public.inventory_batches (id) on delete set null,
  movement_type public.stock_movement_type not null,
  -- Signed: positive adds sellable stock, negative removes it.
  qty_g integer not null,
  -- Free-form link to whatever caused this (reservation id, order id, …).
  reference_type text,
  reference_id uuid,
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),

  constraint stock_movements_qty_non_zero check (qty_g <> 0)
);

comment on table public.stock_movements is
  'Append-only audit ledger. One row per change to product_stock.';

create index stock_movements_product_time_idx
  on public.stock_movements (product_id, created_at desc);

create index stock_movements_reference_idx
  on public.stock_movements (reference_type, reference_id)
  where reference_id is not null;

create index stock_movements_type_time_idx
  on public.stock_movements (movement_type, created_at desc);

-- ---------------------------------------------------------------------------
-- Availability view
--
-- How many packs of each variant can actually be sold right now. One query for the
-- storefront and the admin dashboard instead of per-component round trips.
-- ---------------------------------------------------------------------------

create view public.v_variant_availability as
select
  v.id              as variant_id,
  v.product_id,
  v.label,
  v.pack_weight_g,
  v.price_paise,
  v.cleaning_charge_paise,
  p.category_id,
  p.name_en,
  p.name_ta,
  p.slug,
  s.available_g,
  s.reserved_g,
  -- Integer division: partial packs are not sellable.
  (s.available_g / v.pack_weight_g) as packs_available,
  (
    p.is_active
    and p.is_available
    and v.is_active
    and s.available_g >= v.pack_weight_g
  ) as is_sellable
from public.product_variants v
join public.products p on p.id = v.product_id
join public.product_stock s on s.product_id = v.product_id
where p.is_active;

-- Left as SECURITY INVOKER = false (the default) on purpose: this view is the only
-- public window onto product_stock, which is otherwise admin-only under RLS. The
-- `where p.is_active` filter above is therefore load-bearing, not cosmetic.
comment on view public.v_variant_availability is
  'Sellable pack counts per variant, derived from shared per-product stock. '
  'Public read path; product_stock itself is admin-only.';
