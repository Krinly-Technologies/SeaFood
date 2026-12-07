-- Annai Fish World · Production bootstrap data
--
-- NOT a migration — do not put this in supabase/migrations/ and do not run it
-- via `supabase db reset` (that command loads supabase/seed.sql, which is dev/
-- test data only and must never touch a production database).
--
-- Run this exactly once against the hosted production database, after
-- `supabase db push` has applied every schema migration and before the store
-- opens for real orders:
--
--   psql "$DATABASE_URL" -f supabase/production_bootstrap.sql
--
-- (or paste it into the hosted project's Supabase Studio → SQL Editor and run
-- it there). Every statement is `on conflict ... do nothing`, so running it
-- twice is harmless.
--
-- What this does NOT do, deliberately:
--   - No demo products, categories, coupons, banners, collections, delivery
--     zones, delivery slot templates, riders, customer addresses, opening
--     stock, or test/admin accounts — every one of those lives only in
--     supabase/seed.sql and is invented for local development.
--   - No store_profile / store_hours row. Both are fully self-service via
--     /admin/settings (admin_update_store_profile upserts; store_hours is a
--     plain upsert) — inserting invented placeholder coordinates/phone here
--     risks the real store silently operating on fake data if an admin never
--     revisits that page. Instead: SIGN IN AS ADMIN AND SAVE STORE SETTINGS
--     BEFORE ENABLING CHECKOUT. Until that row exists, delivery zone/slot
--     resolution (which cross-joins store_profile) returns nothing, so
--     checkout stays safely non-functional rather than silently wrong.
--
-- What this DOES bootstrap — genuine structural/reference data, not demo:
--   - cutting_options: a fixed set of six cutting styles. Not admin-
--     configurable anywhere in this app (see src/lib/format.ts's
--     CUTTING_OPTION_IMAGES, keyed by `code`) — nothing else can create these
--     rows, so without this insert no product could ever list a cutting
--     preference. IDs are fresh-generated here (product_cutting_options and
--     order_items key off (product_id, cutting_option_id), never off a
--     hardcoded cutting_options.id), so random UUIDs are safe.
--   - business_settings: operational defaults for the admin "Business rules"
--     editor. `max_outstanding_cod_orders` and `free_delivery_threshold_paise`
--     already arrive via their own migrations (20261203000100,
--     20261206000400) with `on conflict (key) do nothing` — this script adds
--     the handful more seed.sql also sets, with real (not invented) defaults.
--     None of these are read by any SQL function with no fallback — the
--     checkout reservation TTL, for instance, is a hardcoded function default
--     (900s), not sourced from this table — so this section is for a
--     complete admin settings page, not a correctness requirement.

begin;

insert into public.cutting_options (id, code, name_en, name_ta, description, sort_order)
values
  (gen_random_uuid(), 'whole_uncleaned', 'Whole, uncleaned', 'முழு மீன்', 'As it comes off the boat', 1),
  (gen_random_uuid(), 'whole_cleaned', 'Whole, cleaned', 'சுத்தம் செய்யப்பட்டது', 'Gutted and descaled, kept whole', 2),
  (gen_random_uuid(), 'curry_cut', 'Curry cut', 'குழம்பு வெட்டு', 'Bone-in pieces for gravy', 3),
  (gen_random_uuid(), 'steaks', 'Steaks', 'ஸ்டீக்', 'Cross-cut steaks for frying', 4),
  (gen_random_uuid(), 'fillet', 'Fillet', 'ஃபில்லட்', 'Boneless fillet', 5),
  (gen_random_uuid(), 'deveined', 'Peeled & deveined', 'தோல் நீக்கியது', 'Shell off, deveined', 6)
on conflict (code) do nothing;

insert into public.business_settings (key, value, description)
values
  ('currency', '"INR"'::jsonb, 'Display currency. All amounts are stored in paise.'),
  ('business_timezone', '"Asia/Kolkata"'::jsonb,
   'Timezone for business dates and slot cut-offs. Storage is always UTC.'),
  ('low_stock_banner_enabled', 'true'::jsonb,
   'Show the admin dashboard low-stock warning.')
on conflict (key) do nothing;

commit;

-- After running this:
--   1. Sign in to /admin/login with a real admin account (see
--      scripts/provision-account.ts — never the seeded admin@annai.test).
--   2. Go to /admin/settings and save the real store profile (name, address,
--      coordinates, prep lead time) and store hours.
--   3. Go to /admin/delivery and create at least one real delivery zone and
--      slot template — there are none yet, by design.
--   4. Go to /admin/catalogue and add real categories/products, or /admin
--      /storefront for banners/collections — all empty, by design.
--   5. Optionally set a real `support_whatsapp` value and a
--      `free_delivery_threshold_paise` via /admin/settings → Business rules.
