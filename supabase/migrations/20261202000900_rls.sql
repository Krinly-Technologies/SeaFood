-- Annai Fish World · Row Level Security
--
-- Default posture: every table in `public` has RLS enabled. Anonymous and
-- authenticated clients get read access only to catalogue data that is meant to be
-- public; everything operational is admin-only, and every customer-owned row is
-- scoped to its owner.
--
-- Writes to stock, slots, reservations and orders have NO client-facing policy at
-- all. They happen exclusively through the SECURITY DEFINER functions, each of
-- which authorises its own caller. Frontend route guards are never the mechanism.

alter table public.profiles                   enable row level security;
alter table public.customer_addresses         enable row level security;
alter table public.categories                 enable row level security;
alter table public.products                   enable row level security;
alter table public.product_images             enable row level security;
alter table public.cutting_options            enable row level security;
alter table public.product_cutting_options    enable row level security;
alter table public.product_variants           enable row level security;
alter table public.product_stock              enable row level security;
alter table public.inventory_batches          enable row level security;
alter table public.stock_movements            enable row level security;
alter table public.store_profile              enable row level security;
alter table public.delivery_zones             enable row level security;
alter table public.delivery_slot_templates    enable row level security;
alter table public.delivery_slots             enable row level security;
alter table public.delivery_personnel         enable row level security;
alter table public.rider_availability         enable row level security;
alter table public.store_hours                enable row level security;
alter table public.store_closures             enable row level security;
alter table public.orders                     enable row level security;
alter table public.order_items                enable row level security;
alter table public.order_events               enable row level security;
alter table public.payments                   enable row level security;
alter table public.refunds                    enable row level security;
alter table public.checkout_reservations      enable row level security;
alter table public.checkout_reservation_items enable row level security;
alter table public.order_delivery_pins        enable row level security;
alter table public.business_settings          enable row level security;
alter table public.audit_events               enable row level security;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

create policy profiles_select_self_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- Role and is_active are additionally protected by the profiles_role_guard trigger,
-- so even this policy cannot be used to escalate privilege.
create policy profiles_update_self_or_admin on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

create policy addresses_all_own_or_admin on public.customer_addresses
  for all to authenticated
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Catalogue — public reads the live catalogue, admin manages it
-- ---------------------------------------------------------------------------

create policy categories_select_public on public.categories
  for select to anon, authenticated
  using (is_active or public.is_admin());

create policy categories_write_admin on public.categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy products_select_public on public.products
  for select to anon, authenticated
  using (is_active or public.is_admin());

create policy products_write_admin on public.products
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy product_images_select_public on public.product_images
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_images.product_id and p.is_active
    )
  );

create policy product_images_write_admin on public.product_images
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy cutting_options_select_public on public.cutting_options
  for select to anon, authenticated
  using (is_active or public.is_admin());

create policy cutting_options_write_admin on public.cutting_options
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy product_cutting_options_select_public on public.product_cutting_options
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_cutting_options.product_id and p.is_active
    )
  );

create policy product_cutting_options_write_admin on public.product_cutting_options
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy product_variants_select_public on public.product_variants
  for select to anon, authenticated
  using (
    public.is_admin()
    or (
      is_active
      and exists (
        select 1 from public.products p
        where p.id = product_variants.product_id and p.is_active
      )
    )
  );

create policy product_variants_write_admin on public.product_variants
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Inventory — admin only. The public availability path is v_variant_availability.
-- ---------------------------------------------------------------------------

create policy product_stock_select_admin on public.product_stock
  for select to authenticated using (public.is_admin());

create policy inventory_batches_select_admin on public.inventory_batches
  for select to authenticated using (public.is_admin());

create policy stock_movements_select_admin on public.stock_movements
  for select to authenticated using (public.is_admin());

-- No INSERT/UPDATE/DELETE policies: all stock mutation goes through
-- receive_inventory / record_offline_sale / record_wastage / adjust_stock
-- and the checkout functions.

-- ---------------------------------------------------------------------------
-- Store + delivery configuration
-- ---------------------------------------------------------------------------

create policy store_profile_select_public on public.store_profile
  for select to anon, authenticated using (true);

create policy store_profile_write_admin on public.store_profile
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Customers need zone fee and minimum-order values to see a quote.
create policy delivery_zones_select_public on public.delivery_zones
  for select to anon, authenticated
  using (is_active or public.is_admin());

create policy delivery_zones_write_admin on public.delivery_zones
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy store_hours_select_public on public.store_hours
  for select to anon, authenticated using (true);

create policy store_hours_write_admin on public.store_hours
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy store_closures_select_public on public.store_closures
  for select to anon, authenticated using (true);

create policy store_closures_write_admin on public.store_closures
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Templates and raw slot rows stay internal; customers read availability through
-- available_delivery_slots(), which returns counts rather than rows.
create policy slot_templates_all_admin on public.delivery_slot_templates
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy delivery_slots_select_admin on public.delivery_slots
  for select to authenticated using (public.is_admin());

create policy delivery_slots_write_admin on public.delivery_slots
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Riders may read their own record; only admin manages the roster.
create policy delivery_personnel_select_self_or_admin on public.delivery_personnel
  for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

create policy delivery_personnel_write_admin on public.delivery_personnel
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy rider_availability_select_self_or_admin on public.rider_availability
  for select to authenticated
  using (rider_profile_id = auth.uid() or public.is_admin());

create policy rider_availability_write_admin on public.rider_availability
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Orders — customers see only their own
-- ---------------------------------------------------------------------------

create policy orders_select_own_or_admin on public.orders
  for select to authenticated
  using (
    public.is_admin()
    or (customer_profile_id is not null and customer_profile_id = auth.uid())
  );

create policy orders_write_admin on public.orders
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy order_items_select_own_or_admin on public.order_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.customer_profile_id = auth.uid()
    )
  );

create policy order_items_write_admin on public.order_items
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy order_events_select_own_or_admin on public.order_events
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_events.order_id
        and o.customer_profile_id = auth.uid()
    )
  );

create policy order_events_write_admin on public.order_events
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy payments_select_own_or_admin on public.payments
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = payments.order_id
        and o.customer_profile_id = auth.uid()
    )
  );

create policy payments_write_admin on public.payments
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy refunds_select_own_or_admin on public.refunds
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = refunds.order_id
        and o.customer_profile_id = auth.uid()
    )
  );

create policy refunds_write_admin on public.refunds
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Checkout reservations — readable by their owner, mutated only by RPC
-- ---------------------------------------------------------------------------

create policy reservations_select_own_or_admin on public.checkout_reservations
  for select to authenticated
  using (
    public.is_admin()
    or (customer_profile_id is not null and customer_profile_id = auth.uid())
  );

create policy reservation_items_select_own_or_admin on public.checkout_reservation_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.checkout_reservations r
      where r.id = checkout_reservation_items.reservation_id
        and r.customer_profile_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Delivery PINs — no policy for anyone, by design
--
-- RLS is on and there is deliberately no policy, so no client role can read or
-- write this table at all. issue_delivery_pin / verify_delivery_pin are the only
-- way in. Table privileges are revoked too, so this holds even if a policy is
-- added carelessly later.
-- ---------------------------------------------------------------------------

revoke all on public.order_delivery_pins from anon, authenticated;

-- ---------------------------------------------------------------------------
-- System
-- ---------------------------------------------------------------------------

create policy business_settings_select_admin on public.business_settings
  for select to authenticated using (public.is_admin());

create policy business_settings_write_admin on public.business_settings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy audit_events_select_admin on public.audit_events
  for select to authenticated using (public.is_admin());

-- Audit rows are written only by log_audit_event / the audit triggers.
revoke insert, update, delete on public.audit_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Table grants for the public availability view
-- ---------------------------------------------------------------------------

grant select on public.v_variant_availability to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage policies — product images
--
-- The bucket is public-read so the storefront can use plain CDN URLs. Writes are
-- restricted to admins; customers and riders cannot upload anything.
-- ---------------------------------------------------------------------------

create policy product_images_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');

create policy product_images_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

create policy product_images_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

create policy product_images_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
