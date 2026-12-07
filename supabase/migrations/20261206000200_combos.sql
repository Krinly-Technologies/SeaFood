-- Annai Fish World · Seafood combos
--
-- A combo is an ordinary `products` row (is_combo = true) with exactly one
-- `product_variants` row carrying the bundle price — it flows through the
-- existing storefront/cart/order_items code paths completely unchanged,
-- since those only ever see "a product with a variant and a price".
--
-- The one thing a combo does NOT do is carry its own real stock. Every
-- product still gets a `product_stock` row (the existing
-- `products_ensure_stock` trigger fires unconditionally), but a combo's own
-- row is never read or trusted for availability and is never replenished by
-- `receive_inventory` — it is vestigial, left alone by convention, not by a
-- CHECK constraint (adding one would require touching the inventory RPCs'
-- signatures for no behavioural gain). Real stock is drawn, atomically,
-- from each row in `combo_items` against the *component* product's own
-- shared stock pool — exactly the same pool a customer buying that fish on
-- its own would draw from. See `20261206000300_functions_combos.sql` for the
-- checkout-engine side of this (reserve/release/confirm all touch the real
-- component product_stock rows, in the documented ascending-product_id lock
-- order, merged with any ordinary non-combo lines in the same cart).

alter table public.products
  add column is_combo boolean not null default false;

comment on column public.products.is_combo is
  'True for a virtual bundle product. Priced via its one product_variants row; '
  'real stock is drawn from combo_items components, never from this product''s '
  'own (always-vestigial) product_stock row.';

create table public.combo_items (
  id uuid primary key default gen_random_uuid(),
  combo_product_id uuid not null references public.products (id) on delete cascade,
  -- RESTRICT: a component that has ever been part of a sold combo cannot be
  -- hard-deleted, mirroring order_items' own product_id FK.
  component_product_id uuid not null references public.products (id) on delete restrict,
  -- Grams of the component's shared stock pool one combo unit consumes —
  -- exactly the same role product_variants.pack_weight_g plays for a direct sale.
  component_pack_weight_g integer not null,
  display_label text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),

  constraint combo_items_weight_positive check (component_pack_weight_g > 0),
  constraint combo_items_not_self_referential check (combo_product_id <> component_product_id),
  unique (combo_product_id, component_product_id)
);

create index combo_items_combo_idx on public.combo_items (combo_product_id, sort_order);
create index combo_items_component_idx on public.combo_items (component_product_id);

-- Internal ledger: exactly how many grams a reservation line's combo drew from
-- which component, so release/expire/confirm can reverse or consume it
-- precisely without re-deriving it from (possibly since-edited) combo_items.
create table public.checkout_reservation_combo_components (
  id uuid primary key default gen_random_uuid(),
  reservation_item_id uuid not null
    references public.checkout_reservation_items (id) on delete cascade,
  component_product_id uuid not null references public.products (id) on delete restrict,
  reserved_g integer not null,
  created_at timestamptz not null default now(),

  constraint checkout_reservation_combo_components_reserved_positive check (reserved_g > 0)
);

create index checkout_reservation_combo_components_item_idx
  on public.checkout_reservation_combo_components (reservation_item_id);
create index checkout_reservation_combo_components_product_idx
  on public.checkout_reservation_combo_components (component_product_id);

alter table public.combo_items enable row level security;
alter table public.checkout_reservation_combo_components enable row level security;

create policy combo_items_select_public on public.combo_items
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = combo_items.combo_product_id and p.is_active
    )
  );

create policy combo_items_write_admin on public.combo_items
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- No select policy for anyone but admin: this is internal stock-reversal
-- bookkeeping, not a customer-facing receipt line (the combo's own
-- checkout_reservation_items row already carries the customer-visible price
-- and quantity). Mirrors order_delivery_pins' "no policy for anyone" stance.
create policy checkout_reservation_combo_components_select_admin
  on public.checkout_reservation_combo_components
  for select to authenticated
  using (public.is_admin());

-- v_variant_availability (20261202000400_inventory.sql) is the only public
-- window onto sellability; it originally read packs_available/is_sellable
-- straight off the product's own product_stock row. A combo's own row is
-- always zero (see this file's header), so left unchanged every combo would
-- show as permanently out of stock. Recreated here to special-case is_combo:
-- its sellable pack count is the minimum, across its components, of
-- floor(component.available_g / component_pack_weight_g) — the same
-- "how many whole packs can this draw" arithmetic the direct-product branch
-- already does, just taking the binding component instead of its own stock.
create or replace view public.v_variant_availability as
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
  case
    when p.is_combo then coalesce(combo.packs_available, 0)
    else (s.available_g / v.pack_weight_g)
  end as packs_available,
  (
    p.is_active
    and p.is_available
    and v.is_active
    and case
      when p.is_combo then coalesce(combo.packs_available, 0) > 0
      else s.available_g >= v.pack_weight_g
    end
  ) as is_sellable
from public.product_variants v
join public.products p on p.id = v.product_id
join public.product_stock s on s.product_id = v.product_id
left join lateral (
  select min(cs.available_g / ci.component_pack_weight_g) as packs_available
  from public.combo_items ci
  join public.product_stock cs on cs.product_id = ci.component_product_id
  where ci.combo_product_id = p.id
) combo on p.is_combo
where p.is_active;

comment on view public.v_variant_availability is
  'Sellable pack counts per variant, derived from shared per-product stock, or '
  'for a combo, from the minimum across its components. Public read path; '
  'product_stock itself is admin-only.';
