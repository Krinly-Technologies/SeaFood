-- Annai Fish World · Merchandising
--
-- Admin-curated visual merchandising for the storefront: homepage/shop banners and
-- curated product collections ("Today's Fresh Catch", "Bestsellers", seasonal rails).
--
-- These are plain CRUD tables behind RLS, not transactional state like stock or
-- reservations — no SECURITY DEFINER RPC is needed, the same way categories/products
-- need none. Category imagery reuses the existing `categories.image_path` column and
-- the existing `product-images` bucket; it needs nothing new here.
--
-- Collections intentionally carry no image of their own in Phase 1 — a rail renders
-- using each member product's own primary image, so there is no `collections` upload
-- path to provision or secure.

create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text,
  subtitle text,
  cta_label text,
  cta_href text,
  -- Path inside the `storefront-images` storage bucket. Never a base64 payload.
  image_path_desktop text not null,
  image_path_mobile text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  -- Optional display window. Eligibility is evaluated by the service layer
  -- (is_active AND now() within [start_at, end_at)), never enforced by RLS —
  -- an admin must still be able to see and edit a scheduled-but-not-yet-live banner.
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint banners_image_desktop_not_blank check (length(trim(image_path_desktop)) > 0),
  constraint banners_schedule_order check (start_at is null or end_at is null or end_at > start_at)
);

create index banners_active_sort_idx on public.banners (sort_order) where is_active;

create trigger banners_set_updated_at
  before update on public.banners
  for each row execute function public.set_updated_at();

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_en text not null,
  title_ta text,
  subtitle text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint collections_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create index collections_active_sort_idx on public.collections (sort_order) where is_active;

create trigger collections_set_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

-- Manual curation only. No "top N by sales" auto-logic in Phase 1.
create table public.collection_products (
  collection_id uuid not null references public.collections (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),

  primary key (collection_id, product_id)
);

create index collection_products_collection_idx
  on public.collection_products (collection_id, sort_order);

-- ---------------------------------------------------------------------------
-- Row Level Security — same public-read / admin-write shape as categories/products
-- ---------------------------------------------------------------------------

alter table public.banners             enable row level security;
alter table public.collections         enable row level security;
alter table public.collection_products  enable row level security;

create policy banners_select_public on public.banners
  for select to anon, authenticated
  using (is_active or public.is_admin());

create policy banners_write_admin on public.banners
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy collections_select_public on public.collections
  for select to anon, authenticated
  using (is_active or public.is_admin());

create policy collections_write_admin on public.collections
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy collection_products_select_public on public.collection_products
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.collections c
      where c.id = collection_products.collection_id and c.is_active
    )
  );

create policy collection_products_write_admin on public.collection_products
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage — a dedicated `storefront-images` bucket for banner imagery
--
-- Kept separate from `product-images` rather than overloaded, since that bucket's
-- storage policies and admin upload route are written in terms of a per-product
-- join table (product_images) that banners have no equivalent of.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('storefront-images', 'storefront-images', true)
on conflict (id) do nothing;

create policy storefront_images_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'storefront-images');

create policy storefront_images_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'storefront-images' and public.is_admin());

create policy storefront_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'storefront-images' and public.is_admin())
  with check (bucket_id = 'storefront-images' and public.is_admin());

create policy storefront_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'storefront-images' and public.is_admin());
