-- Annai Fish World · Catalogue
-- Categories, products, images, weight variants, and per-product cutting options.
--
-- Money is integer paise. Weight is integer grams. Both throughout, no exceptions.
--
-- Inventory is tracked per PRODUCT, not per variant: a 500 g pack and a 1 kg pack of
-- Vanjaram both draw from the same raw stock. A variant only declares how many grams
-- it consumes (pack_weight_g). See the inventory migration.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_ta text,
  description text,
  image_path text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create index categories_active_sort_idx on public.categories (sort_order) where is_active;

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete restrict,
  slug text not null unique,
  name_en text not null,
  name_ta text,
  description_en text,
  description_ta text,
  -- Reference weight of one whole specimen as sold uncleaned. Informational;
  -- the sellable units are the variants below.
  gross_weight_g integer,
  -- Admin-configured yield estimate shown to customers as a range. Never hardcoded.
  net_weight_min_g integer,
  net_weight_max_g integer,
  -- In the catalogue at all. Soft flag so historical orders keep resolving.
  is_active boolean not null default true,
  -- Listed for sale right now. Flipped by the daily-catch publish action.
  is_available boolean not null default false,
  -- Admin is warned below this level.
  low_stock_threshold_g integer not null default 2000,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint products_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint products_gross_weight_positive
    check (gross_weight_g is null or gross_weight_g > 0),
  constraint products_net_weight_range check (
    (net_weight_min_g is null and net_weight_max_g is null)
    or (
      net_weight_min_g is not null and net_weight_max_g is not null
      and net_weight_min_g > 0
      and net_weight_max_g >= net_weight_min_g
    )
  ),
  constraint products_low_stock_threshold_non_negative check (low_stock_threshold_g >= 0)
);

comment on column public.products.is_available is
  'Admin "today''s catch" toggle. Availability also requires free stock — see v_product_availability.';

create index products_category_idx on public.products (category_id, sort_order);
create index products_listed_idx on public.products (sort_order) where is_active and is_available;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  -- Path inside the `product-images` storage bucket. Never a base64 payload.
  storage_path text not null,
  alt_text text,
  width integer,
  height integer,
  byte_size integer,
  is_primary boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),

  constraint product_images_storage_path_not_blank check (length(trim(storage_path)) > 0)
);

create index product_images_product_idx on public.product_images (product_id, sort_order);

create unique index product_images_one_primary_idx
  on public.product_images (product_id)
  where is_primary;

-- Global vocabulary of cuts the shop can perform.
create table public.cutting_options (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_ta text,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),

  constraint cutting_options_code_format check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$')
);

-- Which cuts are possible for which product, and what each one costs.
-- The composite primary key is referenced by order_items, so the database itself
-- rejects an order that asks for a cut the product does not support.
create table public.product_cutting_options (
  product_id uuid not null references public.products (id) on delete cascade,
  cutting_option_id uuid not null references public.cutting_options (id) on delete restrict,
  extra_charge_paise integer not null default 0,
  -- Expected edible yield for this cut, as a percentage of pack weight.
  yield_pct numeric(5, 2),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),

  primary key (product_id, cutting_option_id),
  constraint product_cutting_options_charge_non_negative check (extra_charge_paise >= 0),
  constraint product_cutting_options_yield_range
    check (yield_pct is null or (yield_pct > 0 and yield_pct <= 100))
);

create unique index product_cutting_options_one_default_idx
  on public.product_cutting_options (product_id)
  where is_default;

-- A sellable pack. Fixed price per pack in Phase 1.
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null,
  -- Grams drawn from the product's shared raw inventory when one pack is sold.
  pack_weight_g integer not null,
  price_paise integer not null,
  cleaning_charge_paise integer not null default 0,
  estimated_net_weight_min_g integer,
  estimated_net_weight_max_g integer,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint product_variants_pack_weight_positive check (pack_weight_g > 0),
  constraint product_variants_price_positive check (price_paise > 0),
  constraint product_variants_cleaning_charge_non_negative check (cleaning_charge_paise >= 0),
  constraint product_variants_net_weight_range check (
    (estimated_net_weight_min_g is null and estimated_net_weight_max_g is null)
    or (
      estimated_net_weight_min_g is not null and estimated_net_weight_max_g is not null
      and estimated_net_weight_min_g > 0
      and estimated_net_weight_max_g >= estimated_net_weight_min_g
      and estimated_net_weight_max_g <= pack_weight_g
    )
  ),
  constraint product_variants_label_not_blank check (length(trim(label)) > 0),
  unique (product_id, label)
);

comment on column public.product_variants.pack_weight_g is
  'Raw grams this pack consumes from the shared product inventory.';

create index product_variants_product_idx on public.product_variants (product_id, sort_order);
create index product_variants_active_idx on public.product_variants (product_id) where is_active;

create trigger product_variants_set_updated_at
  before update on public.product_variants
  for each row execute function public.set_updated_at();
