-- Annai Fish World · Development seed
--
-- SYNTHETIC DEVELOPMENT DATA. Every price, yield, supplier, phone number and
-- coordinate below is invented for local development and must not be taken for
-- real Annai Fish World trading data.
--
-- Loaded by `supabase db reset`. Runs as `postgres`, which is_admin() treats as a
-- privileged connection, so the admin RPCs can be called directly from here.

begin;

-- ---------------------------------------------------------------------------
-- Test accounts
--
-- Local only. Password for all three: DevPassword123
-- Admin and rider accounts are created here the same way the production
-- provisioning script does it: service-side, with the role assigned afterwards.
-- ---------------------------------------------------------------------------

-- confirmation_token / recovery_token / email_change_token_new / email_change
-- have no column default in this GoTrue schema (NULL, not ''), unlike the other
-- token columns. GoTrue's Go driver cannot scan NULL into those string fields,
-- so a user created this way — bypassing the signup API, the same shortcut the
-- production provisioning script and supabase-js's admin.createUser() both
-- avoid — fails every subsequent sign-in with "Database error querying schema"
-- unless these four are set explicitly.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  (
    '00000000-0000-4000-a000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'admin@annai.test',
    extensions.crypt('DevPassword123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dev Admin"}'::jsonb,
    '', '', '', ''
  ),
  (
    '00000000-0000-4000-a000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'customer@annai.test',
    extensions.crypt('DevPassword123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dev Customer"}'::jsonb,
    '', '', '', ''
  ),
  (
    '00000000-0000-4000-a000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'rider@annai.test',
    extensions.crypt('DevPassword123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dev Rider"}'::jsonb,
    '', '', '', ''
  ),
  -- Phase 3: a second rider so dispatch/capacity-sharing scenarios have more
  -- than one rider to assign and balance load across.
  (
    '00000000-0000-4000-a000-000000000004',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'rider2@annai.test',
    extensions.crypt('DevPassword123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dev Rider Two"}'::jsonb,
    '', '', '', ''
  ),
  -- A third rider: enough riders that a realistic multi-rider slot actually
  -- needs load-balancing across more than a pair.
  (
    '00000000-0000-4000-a000-000000000005',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'rider3@annai.test',
    extensions.crypt('DevPassword123', extensions.gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dev Rider Three"}'::jsonb,
    '', '', '', ''
  );

-- GoTrue needs a matching identity row for password sign-in.
insert into auth.identities (
  id, user_id, provider_id, provider, identity_data,
  last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  now(), now(), now()
from auth.users u
where u.email in (
  'admin@annai.test', 'customer@annai.test', 'rider@annai.test', 'rider2@annai.test', 'rider3@annai.test'
);

-- Roles are assigned here, never through signup metadata.
update public.profiles
   set role = 'admin', full_name = 'Dev Admin', phone = '+919940053333'
 where id = '00000000-0000-4000-a000-000000000001';

update public.profiles
   set full_name = 'Dev Customer', phone = '+919840012345'
 where id = '00000000-0000-4000-a000-000000000002';

update public.profiles
   set role = 'delivery', full_name = 'Dev Rider', phone = '+919840054321'
 where id = '00000000-0000-4000-a000-000000000003';

update public.profiles
   set role = 'delivery', full_name = 'Dev Rider Two', phone = '+919840054322'
 where id = '00000000-0000-4000-a000-000000000004';

update public.profiles
   set role = 'delivery', full_name = 'Dev Rider Three', phone = '+919840054323'
 where id = '00000000-0000-4000-a000-000000000005';

-- ---------------------------------------------------------------------------
-- Store
-- ---------------------------------------------------------------------------

insert into public.store_profile (
  id, name, address_line, city, pincode, contact_phone,
  location, prep_lead_minutes, prep_capacity_per_slot
)
values (
  true, 'Annai Fish World', 'Synthetic address · Mylapore', 'Chennai', '600004',
  '+919940053333',
  extensions.st_setsrid(extensions.st_makepoint(80.2707, 13.0827), 4326)::extensions.geography,
  60, 20
)
on conflict (id) do update
  set name = excluded.name,
      address_line = excluded.address_line,
      location = excluded.location;

-- Open every day; Monday is the weekly off in this synthetic calendar.
insert into public.store_hours (day_of_week, open_time, close_time, is_closed)
values
  (0, '06:00', '20:00', false),
  (1, null,    null,    true),
  (2, '06:00', '20:00', false),
  (3, '06:00', '20:00', false),
  (4, '06:00', '20:00', false),
  (5, '06:00', '20:00', false),
  (6, '06:00', '20:00', false);

-- ---------------------------------------------------------------------------
-- Cutting options
-- ---------------------------------------------------------------------------

insert into public.cutting_options (id, code, name_en, name_ta, description, sort_order)
values
  ('00000000-0000-4000-b000-000000000001', 'whole_uncleaned', 'Whole, uncleaned', 'முழு மீன்', 'As it comes off the boat', 1),
  ('00000000-0000-4000-b000-000000000002', 'whole_cleaned', 'Whole, cleaned', 'சுத்தம் செய்யப்பட்டது', 'Gutted and descaled, kept whole', 2),
  ('00000000-0000-4000-b000-000000000003', 'curry_cut', 'Curry cut', 'குழம்பு வெட்டு', 'Bone-in pieces for gravy', 3),
  ('00000000-0000-4000-b000-000000000004', 'steaks', 'Steaks', 'ஸ்டீக்', 'Cross-cut steaks for frying', 4),
  ('00000000-0000-4000-b000-000000000005', 'fillet', 'Fillet', 'ஃபில்லட்', 'Boneless fillet', 5),
  ('00000000-0000-4000-b000-000000000006', 'deveined', 'Peeled & deveined', 'தோல் நீக்கியது', 'Shell off, deveined', 6);

-- ---------------------------------------------------------------------------
-- Categories — reuse the existing marketing imagery
-- ---------------------------------------------------------------------------

insert into public.categories (id, slug, name_en, name_ta, description, image_path, sort_order)
values
  ('00000000-0000-4000-c000-000000000001', 'fish', 'Fish', 'மீன்', 'Seer, snapper and the day''s whole catch', '/assets/categories/fish.jpg', 1),
  ('00000000-0000-4000-c000-000000000002', 'prawns', 'Prawns', 'இறால்', 'Hand-picked, firm-bodied prawns', '/assets/categories/prawns.jpg', 2),
  ('00000000-0000-4000-c000-000000000003', 'crab', 'Crab', 'நண்டு', 'Live-sourced mud crab, cleaned to order', '/assets/categories/crab.jpg', 3),
  ('00000000-0000-4000-c000-000000000004', 'other', 'Squid & More', 'கணவாய்', 'Squid and the rest of the coastal catch', '/assets/categories/other.jpg', 4);

-- ---------------------------------------------------------------------------
-- Products — SYNTHETIC weights, yields and prices
-- ---------------------------------------------------------------------------

insert into public.products (
  id, category_id, slug, name_en, name_ta, description_en,
  gross_weight_g, net_weight_min_g, net_weight_max_g,
  is_active, is_available, low_stock_threshold_g, sort_order
)
values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001',
   'vanjaram-seer-fish', 'Vanjaram (Seer Fish)', 'வஞ்சிரம்',
   'Firm white flesh, very few bones. Best as steaks.',
   1000, 680, 780, true, true, 3000, 1),

  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000001',
   'sankara-red-snapper', 'Sankara (Red Snapper)', 'சங்கரா',
   'Sweet, delicate flesh. A Chennai everyday favourite.',
   600, 380, 450, true, true, 2500, 2),

  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000001',
   'paal-sura-milk-shark', 'Paal Sura (Milk Shark)', 'பால் சுரா',
   'Boneless, mild. Traditionally made into sura puttu.',
   900, 600, 700, true, false, 2000, 3),

  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-c000-000000000002',
   'tiger-prawns', 'Tiger Prawns', 'புலி இறால்',
   'Large banded prawns, excellent for roast and biryani.',
   null, null, null, true, true, 1500, 4),

  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-c000-000000000002',
   'nattu-eral-small-prawns', 'Nattu Eral (Small Prawns)', 'நாட்டு இறால்',
   'Small local prawns. Sweet, ideal for thokku.',
   null, null, null, true, true, 1000, 5),

  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-c000-000000000003',
   'mud-crab', 'Mud Crab', 'சேற்று நண்டு',
   'Live-sourced, meaty claws. Cleaned to order.',
   500, 300, 360, true, true, 2000, 6),

  ('00000000-0000-4000-d000-000000000007', '00000000-0000-4000-c000-000000000004',
   'kanava-squid', 'Kanava (Squid)', 'கணவாய்',
   'Cleaned tubes, tender when cooked fast.',
   null, null, null, true, true, 1000, 7);

-- Eligible cuts per product. A cut absent here cannot be ordered — the composite
-- foreign key on order_items enforces it at the database level.
insert into public.product_cutting_options
  (product_id, cutting_option_id, extra_charge_paise, yield_pct, is_default)
values
  -- Vanjaram: whole, cleaned, curry cut, steaks (no fillet in this synthetic setup)
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-b000-000000000001', 0, 100.00, false),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-b000-000000000002', 2000, 82.00, false),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-b000-000000000003', 3000, 74.00, true),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-b000-000000000004', 3500, 70.00, false),

  -- Sankara
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-b000-000000000001', 0, 100.00, false),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-b000-000000000002', 1500, 76.00, true),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-b000-000000000003', 2000, 68.00, false),

  -- Paal Sura: boneless, so fillet is possible here
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-b000-000000000002', 1500, 80.00, true),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-b000-000000000003', 2000, 72.00, false),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-b000-000000000005', 4000, 62.00, false),

  -- Tiger prawns
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-b000-000000000006', 3000, 58.00, false),

  -- Small prawns
  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-b000-000000000006', 2500, 52.00, false),

  -- Mud crab: whole only
  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-b000-000000000002', 2000, 88.00, false),

  -- Squid
  ('00000000-0000-4000-d000-000000000007', '00000000-0000-4000-b000-000000000002', 1500, 70.00, true);

-- ---------------------------------------------------------------------------
-- Additional species, added to round out the catalogue to the business's
-- full target fish list. SYNTHETIC weights, yields and prices, same as the
-- rest of this file. Images for these are documented and sourced the same
-- way as the first 7 products — see public/assets/products/ATTRIBUTIONS.md —
-- and must be uploaded through the admin catalogue image uploader once this
-- seed has run, since product_images.storage_path always resolves through
-- the hosted product-images bucket (see publicImageUrl in src/lib/format.ts),
-- never a /public path.
-- ---------------------------------------------------------------------------

insert into public.products (
  id, category_id, slug, name_en, name_ta, description_en,
  gross_weight_g, net_weight_min_g, net_weight_max_g,
  is_active, is_available, low_stock_threshold_g, sort_order
)
values
  ('00000000-0000-4000-d000-000000000009', '00000000-0000-4000-c000-000000000001',
   'nethili-anchovy', 'Anchovy', 'நெத்திலி',
   'Small, flavourful fish, perfect for crispy fry and traditional curries.',
   null, null, null, true, true, 1500, 8),

  ('00000000-0000-4000-d000-000000000010', '00000000-0000-4000-c000-000000000001',
   'vaaval-silver-pomfret', 'Silver Pomfret', 'வாவல்',
   'Delicate, soft-textured fish with a mild flavour. Excellent for frying and steaming.',
   400, 260, 320, true, true, 2000, 9),

  ('00000000-0000-4000-d000-000000000011', '00000000-0000-4000-c000-000000000002',
   'iral-prawns', 'Prawns', 'இறால்',
   'Juicy and delicious seafood, perfect for fry, masala and curry.',
   null, null, null, true, true, 1500, 10),

  ('00000000-0000-4000-d000-000000000012', '00000000-0000-4000-c000-000000000001',
   'seela-barracuda', 'Barracuda', 'சீலா',
   'Firm-fleshed fish with a distinctive taste, ideal for curry and frying.',
   800, 550, 650, true, true, 2000, 11),

  ('00000000-0000-4000-d000-000000000013', '00000000-0000-4000-c000-000000000001',
   'sura-shark', 'Shark', 'சுறா',
   'Meaty fish with a firm texture, popular for traditional shark puttu and curry.',
   900, 600, 700, true, true, 2000, 12),

  ('00000000-0000-4000-d000-000000000014', '00000000-0000-4000-c000-000000000001',
   'ayila-indian-mackerel', 'Indian Mackerel', 'அயிலை',
   'Oily fish rich in flavour, excellent for spicy fry and curry.',
   null, null, null, true, true, 1500, 13),

  ('00000000-0000-4000-d000-000000000015', '00000000-0000-4000-c000-000000000001',
   'mathi-sardine', 'Sardine', 'மத்தி',
   'Nutritious oily fish with a rich flavour, perfect for traditional curry and fry.',
   null, null, null, true, true, 1500, 14),

  ('00000000-0000-4000-d000-000000000016', '00000000-0000-4000-c000-000000000004',
   'kadamba-squid', 'Squid', 'கடம்பா',
   'Tender seafood with a unique texture, delicious in fry and masala preparations.',
   null, null, null, true, true, 1500, 15),

  ('00000000-0000-4000-d000-000000000017', '00000000-0000-4000-c000-000000000003',
   'nandu-crab', 'Crab', 'நண்டு',
   'Fresh, flavourful seafood with rich meat, ideal for crab masala and curry.',
   450, 280, 340, true, true, 2000, 16),

  ('00000000-0000-4000-d000-000000000018', '00000000-0000-4000-c000-000000000001',
   'soorai-tuna', 'Tuna', 'சூரை',
   'Firm-fleshed fish with a rich taste, suitable for steaks, fry and curry.',
   null, null, null, true, true, 2000, 17),

  ('00000000-0000-4000-d000-000000000019', '00000000-0000-4000-c000-000000000001',
   'karimeen-pearl-spot', 'Pearl Spot', 'கரிமீன்',
   'Tender fish with a distinctive flavour, delicious when fried or cooked in curry.',
   250, 160, 200, true, true, 1500, 18);

insert into public.product_cutting_options
  (product_id, cutting_option_id, extra_charge_paise, yield_pct, is_default)
values
  -- Anchovy: sold whole, bulk
  ('00000000-0000-4000-d000-000000000009', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000009', '00000000-0000-4000-b000-000000000002', 1000, 85.00, false),

  -- Silver Pomfret
  ('00000000-0000-4000-d000-000000000010', '00000000-0000-4000-b000-000000000001', 0, 100.00, false),
  ('00000000-0000-4000-d000-000000000010', '00000000-0000-4000-b000-000000000002', 1500, 78.00, true),
  ('00000000-0000-4000-d000-000000000010', '00000000-0000-4000-b000-000000000003', 2000, 70.00, false),

  -- Prawns (generic)
  ('00000000-0000-4000-d000-000000000011', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000011', '00000000-0000-4000-b000-000000000006', 2500, 55.00, false),

  -- Barracuda
  ('00000000-0000-4000-d000-000000000012', '00000000-0000-4000-b000-000000000001', 0, 100.00, false),
  ('00000000-0000-4000-d000-000000000012', '00000000-0000-4000-b000-000000000002', 2000, 80.00, true),
  ('00000000-0000-4000-d000-000000000012', '00000000-0000-4000-b000-000000000003', 2500, 72.00, false),

  -- Shark (generic)
  ('00000000-0000-4000-d000-000000000013', '00000000-0000-4000-b000-000000000002', 1500, 80.00, true),
  ('00000000-0000-4000-d000-000000000013', '00000000-0000-4000-b000-000000000003', 2000, 72.00, false),

  -- Indian Mackerel
  ('00000000-0000-4000-d000-000000000014', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000014', '00000000-0000-4000-b000-000000000002', 1000, 84.00, false),

  -- Sardine
  ('00000000-0000-4000-d000-000000000015', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000015', '00000000-0000-4000-b000-000000000002', 1000, 85.00, false),

  -- Squid (kadamba)
  ('00000000-0000-4000-d000-000000000016', '00000000-0000-4000-b000-000000000002', 1500, 70.00, true),

  -- Crab (generic)
  ('00000000-0000-4000-d000-000000000017', '00000000-0000-4000-b000-000000000001', 0, 100.00, true),
  ('00000000-0000-4000-d000-000000000017', '00000000-0000-4000-b000-000000000002', 2000, 88.00, false),

  -- Tuna: steaks, curry cut
  ('00000000-0000-4000-d000-000000000018', '00000000-0000-4000-b000-000000000003', 2000, 75.00, false),
  ('00000000-0000-4000-d000-000000000018', '00000000-0000-4000-b000-000000000004', 2500, 70.00, true),

  -- Pearl Spot
  ('00000000-0000-4000-d000-000000000019', '00000000-0000-4000-b000-000000000001', 0, 100.00, false),
  ('00000000-0000-4000-d000-000000000019', '00000000-0000-4000-b000-000000000002', 1500, 78.00, true);

insert into public.product_variants (
  product_id, label, pack_weight_g, price_paise, cleaning_charge_paise,
  estimated_net_weight_min_g, estimated_net_weight_max_g, sort_order
)
values
  -- Anchovy — synthetic ₹ per pack
  ('00000000-0000-4000-d000-000000000009', '500 g pack', 500,  9000, 0, 420, 480, 1),

  -- Silver Pomfret
  ('00000000-0000-4000-d000-000000000010', '500 g pack', 500, 40000, 0, 330, 380, 1),

  -- Prawns (generic)
  ('00000000-0000-4000-d000-000000000011', '500 g pack', 500, 25000, 0, 300, 350, 1),

  -- Barracuda
  ('00000000-0000-4000-d000-000000000012', '500 g pack', 500, 17500, 0, 350, 400, 1),
  ('00000000-0000-4000-d000-000000000012', '1 kg pack', 1000, 35000, 0, 700, 800, 2),

  -- Shark (generic)
  ('00000000-0000-4000-d000-000000000013', '500 g pack', 500, 15000, 0, 330, 390, 1),

  -- Indian Mackerel
  ('00000000-0000-4000-d000-000000000014', '500 g pack', 500, 12000, 0, 400, 450, 1),

  -- Sardine
  ('00000000-0000-4000-d000-000000000015', '500 g pack', 500,  7500, 0, 420, 470, 1),

  -- Squid (kadamba)
  ('00000000-0000-4000-d000-000000000016', '500 g pack', 500, 19000, 0, 340, 380, 1),

  -- Crab (generic)
  ('00000000-0000-4000-d000-000000000017', '1 kg pack', 1000, 45000, 0, 600, 720, 1),

  -- Tuna
  ('00000000-0000-4000-d000-000000000018', '500 g pack', 500, 19000, 0, 350, 400, 1),
  ('00000000-0000-4000-d000-000000000018', '1 kg pack', 1000, 38000, 0, 700, 800, 2),

  -- Pearl Spot
  ('00000000-0000-4000-d000-000000000019', '500 g pack', 500, 37500, 0, 190, 220, 1);

-- ---------------------------------------------------------------------------
-- A seeded combo, to exercise and demonstrate component-level stock
-- deduction out of the box (see 20261206000200_combos.sql). It draws real
-- stock from three already-seeded products' own pools — no separate
-- inventory, no new stock type.
-- ---------------------------------------------------------------------------

insert into public.categories (id, slug, name_en, name_ta, description, image_path, sort_order)
values
  ('00000000-0000-4000-c000-000000000005', 'combos', 'Combos', 'காம்போ', 'Curated bundles at a bundle price', null, 0);

insert into public.products (
  id, category_id, slug, name_en, name_ta, description_en,
  gross_weight_g, net_weight_min_g, net_weight_max_g,
  is_active, is_available, is_combo, low_stock_threshold_g, sort_order
)
values
  ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-c000-000000000005',
   'weekend-seafood-combo', 'Weekend Seafood Combo', 'வார இறுதி கடல் உணவு காம்போ',
   'Tiger prawns, mud crab and vanjaram steaks — a weekend-sized spread at a bundle price.',
   null, null, null, true, true, true, 0, 1);

insert into public.product_variants (
  product_id, label, pack_weight_g, price_paise, cleaning_charge_paise,
  estimated_net_weight_min_g, estimated_net_weight_max_g, sort_order
)
values
  -- Sum of the three components below (250 + 1000 + 500 g), at a bundle
  -- price below the sum of their individual pack prices (24000 + 58000 +
  -- 65000 = 147000).
  ('00000000-0000-4000-d000-000000000008', 'Combo pack', 1750, 135000, 0, 1600, 1750, 1);

insert into public.combo_items (combo_product_id, component_product_id, component_pack_weight_g, display_label, sort_order)
values
  ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-d000-000000000004', 250, 'Tiger Prawns (250 g)', 1),
  ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-d000-000000000006', 1000, 'Mud Crab (1 kg)', 2),
  ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-d000-000000000001', 500, 'Vanjaram Steaks (500 g)', 3);

-- Weight variants. Several variants of one product deliberately share that
-- product's single pool of raw stock.
insert into public.product_variants (
  product_id, label, pack_weight_g, price_paise, cleaning_charge_paise,
  estimated_net_weight_min_g, estimated_net_weight_max_g, sort_order
)
values
  -- Vanjaram — synthetic ₹ per pack
  ('00000000-0000-4000-d000-000000000001', '500 g pack',  500,  65000, 0, 340, 390, 1),
  ('00000000-0000-4000-d000-000000000001', '1 kg pack',  1000, 128000, 0, 680, 780, 2),

  -- Sankara
  ('00000000-0000-4000-d000-000000000002', '500 g pack',  500,  32000, 0, 310, 370, 1),
  ('00000000-0000-4000-d000-000000000002', '1 kg pack',  1000,  62000, 0, 630, 750, 2),

  -- Paal Sura
  ('00000000-0000-4000-d000-000000000003', '500 g pack',  500,  28000, 0, 330, 390, 1),

  -- Tiger prawns
  ('00000000-0000-4000-d000-000000000004', '250 g pack',  250,  24000, 0, 140, 170, 1),
  ('00000000-0000-4000-d000-000000000004', '500 g pack',  500,  46000, 0, 290, 340, 2),

  -- Small prawns
  ('00000000-0000-4000-d000-000000000005', '500 g pack',  500,  22000, 0, 250, 300, 1),

  -- Mud crab
  ('00000000-0000-4000-d000-000000000006', '1 kg pack',  1000,  58000, 0, 600, 720, 1),

  -- Squid
  ('00000000-0000-4000-d000-000000000007', '500 g pack',  500,  21000, 0, 340, 380, 1);

-- ---------------------------------------------------------------------------
-- Delivery zones — SYNTHETIC geography around Chennai
-- ---------------------------------------------------------------------------

insert into public.delivery_zones (
  id, name, description, center, radius_m,
  delivery_fee_paise, min_order_paise, max_orders_per_slot, sort_order
)
values
  (
    '00000000-0000-4000-e000-000000000001',
    'Central Chennai', 'Mylapore, T. Nagar, Triplicane and nearby',
    extensions.st_setsrid(extensions.st_makepoint(80.2707, 13.0827), 4326)::extensions.geography,
    6000, 4000, 30000, null, 1
  ),
  (
    '00000000-0000-4000-e000-000000000002',
    'South Chennai', 'Adyar, Velachery, Thiruvanmiyur',
    extensions.st_setsrid(extensions.st_makepoint(80.2500, 12.9800), 4326)::extensions.geography,
    8000, 6000, 50000, 8, 2
  );

-- A drawn-polygon zone, to exercise the boundary branch of resolve_delivery_zone.
insert into public.delivery_zones (
  id, name, description, boundary,
  delivery_fee_paise, min_order_paise, sort_order
)
values (
  '00000000-0000-4000-e000-000000000003',
  'North Chennai', 'Royapuram and Tondiarpet (polygon-defined)',
  extensions.st_geomfromtext(
    'MULTIPOLYGON(((
       80.270 13.100,
       80.320 13.100,
       80.320 13.150,
       80.270 13.150,
       80.270 13.100
     )))', 4326
  )::extensions.geography,
  5000, 40000, 3
);

-- ---------------------------------------------------------------------------
-- Delivery slot templates
--
-- These four windows are SEED EXAMPLES only. No business logic anywhere in the
-- codebase refers to these times.
-- ---------------------------------------------------------------------------

insert into public.delivery_slot_templates (
  name, start_time, end_time, days_of_week,
  capacity_orders, cutoff_minutes_before_start, advance_booking_days, sort_order
)
values
  ('Early morning', '07:00', '09:00', array[0,2,3,4,5,6]::smallint[], 12, 120, 3, 1),
  ('Mid morning',   '09:00', '11:00', array[0,2,3,4,5,6]::smallint[], 12, 120, 3, 2),
  ('Late morning',  '11:00', '13:00', array[0,2,3,4,5,6]::smallint[], 10, 120, 3, 3),
  ('Evening',       '16:00', '18:00', array[0,2,3,4,5,6]::smallint[], 10,  90, 3, 4);

-- ---------------------------------------------------------------------------
-- Riders
-- ---------------------------------------------------------------------------

insert into public.delivery_personnel (profile_id, code, vehicle_number, slot_order_capacity)
values
  ('00000000-0000-4000-a000-000000000003', 'RIDER1', 'TN-01-AB-0001', 5),
  ('00000000-0000-4000-a000-000000000004', 'RIDER2', 'TN-01-AB-0002', 5),
  ('00000000-0000-4000-a000-000000000005', 'RIDER3', 'TN-01-AB-0003', 5);

-- ---------------------------------------------------------------------------
-- Opening stock — through the real RPC, so the ledger and batches are populated
-- exactly as they would be in production.
-- ---------------------------------------------------------------------------

select public.receive_inventory(
  '00000000-0000-4000-d000-000000000001'::uuid, 25000, 95000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000002'::uuid, 18000, 42000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000003'::uuid, 12000, 38000,
  'Synthetic supplier · Royapuram', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000004'::uuid, 9000, 72000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000005'::uuid, 7000, 30000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000006'::uuid, 15000, 46000,
  'Synthetic supplier · Pulicat', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000007'::uuid, 8000, 26000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);

-- A second Vanjaram batch at a different cost, so FIFO draw-down and
-- per-batch cost retention are visible in local data.
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000001'::uuid, 10000, 102000,
  'Synthetic supplier · Ennore', null, null, 'Second seed batch, higher cost'
);

-- Opening stock for the additional species above.
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000009'::uuid, 10000, 14000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000010'::uuid, 12000, 68000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000011'::uuid, 9000, 38000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000012'::uuid, 11000, 26000,
  'Synthetic supplier · Royapuram', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000013'::uuid, 11000, 24000,
  'Synthetic supplier · Royapuram', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000014'::uuid, 9000, 16000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000015'::uuid, 9000, 10000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000016'::uuid, 8000, 22000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000017'::uuid, 10000, 32000,
  'Synthetic supplier · Pulicat', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000018'::uuid, 12000, 30000,
  'Synthetic supplier · Kasimedu', null, null, 'Seed batch'
);
select public.receive_inventory(
  '00000000-0000-4000-d000-000000000019'::uuid, 7000, 42000,
  'Synthetic supplier · Pulicat', null, null, 'Seed batch'
);

-- ---------------------------------------------------------------------------
-- Customer address
-- ---------------------------------------------------------------------------

insert into public.customer_addresses (
  profile_id, label, recipient_name, recipient_phone,
  line1, line2, city, pincode, location, zone_id, is_default
)
values (
  '00000000-0000-4000-a000-000000000002', 'Home', 'Dev Customer', '+919840012345',
  '12 Synthetic Street', 'Mylapore', 'Chennai', '600004',
  extensions.st_setsrid(extensions.st_makepoint(80.2690, 13.0330), 4326)::extensions.geography,
  '00000000-0000-4000-e000-000000000001', true
);

-- ---------------------------------------------------------------------------
-- Coupons — SYNTHETIC
-- ---------------------------------------------------------------------------

insert into public.coupons (
  code, description, discount_type, value, max_discount_paise,
  min_order_paise, usage_limit_total, usage_limit_per_customer
)
values
  ('WELCOME10', '10% off your first order, up to ₹100', 'percent', 10, 10000, 30000, null, 1),
  ('FLAT50', '₹50 off orders over ₹500', 'fixed', 5000, null, 50000, 200, 3);

-- ---------------------------------------------------------------------------
-- Business settings
-- ---------------------------------------------------------------------------

insert into public.business_settings (key, value, description)
values
  ('checkout_reservation_ttl_seconds', '900'::jsonb,
   'How long a checkout hold survives before it is released automatically.'),
  ('currency', '"INR"'::jsonb, 'Display currency. All amounts are stored in paise.'),
  ('business_timezone', '"Asia/Kolkata"'::jsonb,
   'Timezone for business dates and slot cut-offs. Storage is always UTC.'),
  ('support_whatsapp', '"+919940053333"'::jsonb,
   'Click-to-chat number for manual customer support.'),
  ('low_stock_banner_enabled', 'true'::jsonb,
   'Show the admin dashboard low-stock warning.');

-- ---------------------------------------------------------------------------
-- Storefront merchandising — SYNTHETIC
--
-- Banner images point at existing /public brand photography rather than a
-- real storefront-images upload, so local dev shows real artwork without
-- requiring a seed script to upload files to storage. resolveStorefrontImage()
-- in lib/format.ts treats a leading "/" as a /public path for this reason.
-- ---------------------------------------------------------------------------

insert into public.banners (
  id, title, subtitle, cta_label, cta_href, image_path_desktop, sort_order
)
values
  ('00000000-0000-4000-f000-000000000001', 'Fresh off the Chennai coast',
   'Cleaned and cut to order, delivered in your chosen slot',
   'Order now', '/shop', '/assets/stock/chennai-fish-market.jpg', 1),
  ('00000000-0000-4000-f000-000000000002', 'Today''s Fresh Catch',
   'Hand-picked seer, prawns, crab and more',
   'Browse the catch', '/shop', '/assets/fish-animation/backgrounds/hero.png', 2);

insert into public.collections (id, slug, title_en, title_ta, subtitle, sort_order)
values
  ('00000000-0000-4000-f000-000000000011', 'today-fresh-catch', 'Today''s Fresh Catch',
   'இன்றைய பிடிப்பு', 'Landed and cleaned this morning', 1),
  ('00000000-0000-4000-f000-000000000012', 'bestsellers', 'Bestsellers', 'அதிகம் விற்பனையானவை',
   'What Chennai keeps ordering', 2);

insert into public.collection_products (collection_id, product_id, sort_order)
values
  ('00000000-0000-4000-f000-000000000011', '00000000-0000-4000-d000-000000000001', 1),
  ('00000000-0000-4000-f000-000000000011', '00000000-0000-4000-d000-000000000004', 2),
  ('00000000-0000-4000-f000-000000000011', '00000000-0000-4000-d000-000000000006', 3),
  ('00000000-0000-4000-f000-000000000012', '00000000-0000-4000-d000-000000000002', 1),
  ('00000000-0000-4000-f000-000000000012', '00000000-0000-4000-d000-000000000004', 2),
  ('00000000-0000-4000-f000-000000000012', '00000000-0000-4000-d000-000000000005', 3),
  ('00000000-0000-4000-f000-000000000012', '00000000-0000-4000-d000-000000000007', 4),
  ('00000000-0000-4000-f000-000000000012', '00000000-0000-4000-d000-000000000008', 5);

commit;
