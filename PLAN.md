# PLAN.md — Annai Fish World roadmap

Four phases. Each is designed to support the next without premature
abstraction for work that hasn't started. See `CLAUDE.md` for the
architectural decisions behind Phase 1's implementation.

## Phase 1 — Foundation & Commerce Engine ✅ complete

Identity and roles, catalogue, inventory, delivery zones/slots, and the
checkout reservation foundation (reservation + order rows, but no live
payment capture).

**Done:**
- [x] Identity: Customer (email/password + Google OAuth wiring, browse
      without auth), Admin (email/password, TOTP MFA enroll/verify, no public
      registration), Delivery (admin-provisioned, no public registration).
      Role/`is_active` change protected by a BEFORE UPDATE trigger
      (`profiles_role_guard`) independent of RLS.
- [x] Catalogue: categories, products (EN/TA names, gross/net weight range),
      product images (WebP re-encode, EXIF-stripped, admin-only upload),
      cutting options with a composite-FK allow-list per product, weight
      variants sharing one stock pool per product.
- [x] Inventory: `receive_inventory`, `record_offline_sale`,
      `record_wastage`, `adjust_stock`, `publish_daily_catch` — all
      transactional RPCs, append-only `stock_movements` ledger, FIFO batch
      draw-down with per-batch cost retention.
- [x] Delivery: store profile + PostGIS serviceability (radius or polygon
      zones), slot templates → generated dated slots, rider accounts +
      availability, store hours/closures, effective capacity = min(slot,
      rider, prep capacity) computed per request, never pre-allocated.
- [x] Commerce foundation: `reserve_checkout`/`confirm_reservation`/
      `release_reservation` with row locking, a documented lock order,
      idempotency keys, a per-customer in-flight rate limit, and a lazy,
      advisory-lock-guarded expiry sweep (no cron dependency).
- [x] Admin portal: Dashboard, Catalogue, Inventory, Delivery, Settings — the
      five specified modules, all reading real data, no placeholder pages.
- [x] RLS on every table; inventory/slot/reservation tables have no
      client-facing write policy at all — only the RPCs above can mutate
      them.
- [x] Local dev stack: Supabase CLI (Postgres 17 + PostGIS, Auth, Storage,
      Studio, Mailpit), versioned migrations, synthetic seed data,
      `.env.example`, `npm run env:local`/`db:reset`/`db:backup`.
- [x] Tests: Vitest integration tests against the real local Postgres
      (concurrent oversell/overbook, idempotent replay, shared-inventory
      variants, impossible cutting options, expiry release, cross-role RLS);
      Playwright smoke tests (landing page regression, role-gated redirects,
      a real admin sign-in).
- [x] `npm run verify` (typecheck + lint + test + build) and CI
      (`.github/workflows/ci.yml`) both green.

**Known limitations, by design (not bugs):** no Razorpay capture (reservation
plumbing is tested, payment row is a manual/placeholder record), no customer-
facing storefront pages yet (admin-only UI so far — the storefront is Phase
2), no WhatsApp/FCM notifications, no live GPS tracking, no automated backups
(documented manual procedure instead), Google OAuth and production SMTP are
wired but need real external credentials (see README · External configuration
required).

## Phase 2 — Customer Commerce ✅ complete

Customer-facing storefront on top of Phase 1's catalogue/delivery/reservation
foundation, Cash on Delivery only (no Razorpay — deferred to Phase 4+).

**Done:**
- [x] Storefront: `/shop` (category tabs, EN search, live catalogue),
      `/shop/[slug]` product detail (weight variants, cutting options,
      gross/net weight transparency, related products), persisted guest
      cart (Zustand + localStorage), cart drawer.
- [x] Authentication: email/password + Google OAuth, login required only at
      checkout (`requireRole("customer")` in `/checkout`, not a proxy rule).
- [x] Location & delivery: browser GPS or manual pin drop (Leaflet +
      OpenStreetMap, no paid maps API), saved address book
      (`save_customer_address` resolves the delivery zone server-side so a
      client can never fake a cheaper zone), slot picker over the existing
      `available_delivery_slots()` capacity engine.
- [x] COD checkout: address → slot → review → confirm, server-authoritative
      pricing/coupons/inventory/slot availability via the existing
      `reserve_checkout`/`confirm_reservation` RPCs (extended, not replaced),
      a configurable outstanding-COD-orders cap
      (`business_settings.max_outstanding_cod_orders`), atomic order
      placement, no payment gateway.
- [x] Retention: order history/detail/tracking (`/account/orders`), customer
      self-cancellation while still `confirmed` (`cancel_order` — restores
      stock and slot capacity), one-click reorder at current prices/
      availability, percentage/fixed coupons with usage limits
      (`validate_coupon`, `coupon_redemptions`), WhatsApp click-to-chat.
- [x] Admin: `/admin/orders` realtime inbox (Supabase Realtime on
      `public.orders`, optional chime), status filters, forward-only status
      progression (`admin_update_order_status`), authorized cancellation,
      `/admin/coupons` management.
- [x] Tests: `tests/phase2-commerce.test.ts` (coupons, cancellation
      restoring stock/slot, COD cap, admin status progression + non-admin
      rejection) — 8 new tests, all passing against real local Postgres.
      `tests/rls.test.ts` gained a regression block for the privilege-
      escalation bug below.
- [x] Full `npm run verify` (typecheck + lint + test + build) green.

**Critical fix landed in this phase:** `is_admin()` previously resolved
`true` for *any* caller once invoked from inside a `SECURITY DEFINER`
function, because `current_user` becomes the function's owner (`postgres`)
during execution — a real, previously-undetected privilege-escalation bug
affecting every admin-gated RPC since Phase 1. Fixed via `session_user` +
`auth.role()` instead of `current_user`; see `CLAUDE.md`'s "Locked
architectural decisions" for the full writeup and the regression tests in
`tests/rls.test.ts`.

**Known limitations, by design (not bugs):** Cash on Delivery is the only
payment method — Razorpay capture/webhooks are Phase 4+ work; rider
assignment, delivery PIN verification UI, and live GPS tracking shipped in
Phase 3 below. The admin orders table gained a narrow-viewport card layout in
Phase 3 as well (`src/app/admin/orders/page.tsx`); the rest of the admin back
office stays desktop-first by design.

## Phase 3 — Operations, Dispatch & Delivery ✅ complete

Admin fulfilment, dispatch and COD settlement on top of Phase 1's
`delivery_personnel`/`rider_availability`/`verify_delivery_pin` primitives
(implemented and tested in Phase 1, wired to no UI until now) and Phase 2's
order pipeline.

**Done:**
- [x] Order fulfilment: `/admin/dispatch` (slot picker, consolidated prep
      quantities/cutting instructions across a slot, rider load, deterministic
      nearest-neighbour `suggest_rider_assignments` with admin approve/
      override), `/admin/orders/[orderId]/label` (packing checklist +
      printable label), reschedule/return-undeliverable actions on the order
      detail page, `/admin/orders` narrow-viewport card list.
- [x] Dispatch funnel is derived, not a new enum: Preparing = `preparing`;
      Packed = `ready_for_dispatch` + no rider; Assigned = `ready_for_dispatch`
      + a rider; Out for Delivery = `dispatched`; Delivered = `delivered`.
- [x] Security: closed the direct admin `dispatched → delivered` bypass
      (`admin_update_order_status` no longer allows it). Completing a delivery
      now requires PIN verification (`rider_confirm_delivery`) or the audited
      admin exception `admin_force_confirm_delivery` (reason required, logged
      to `order_events` and `log_audit_event`).
- [x] COD accuracy: `cod_collected_paise` is recorded independently of
      `payment_status`, which only flips to `paid` when the collected amount
      covers the total — a shortfall stays visible on the order and in
      `v_rider_cash_balance`, never silently rounded up. Settlement creation
      (`admin_create_cod_settlement`) stamps `cod_settlement_id` on every
      order it pulls in, in the same transaction, so a second settlement for
      the same rider can never double-count an order.
- [x] Concurrency: `delivery_personnel` row locked `FOR UPDATE` inside
      `admin_assign_rider` to serialize concurrent assignment to the same
      rider (capacity overload rejected with `23514`); `pg_advisory_xact_lock`
      keyed per rider inside settlement creation; `rider_confirm_delivery`'s
      final `orders` update is a guarded `where status = 'dispatched'` so a
      racing duplicate confirmation is a no-op, not a double-collection.
- [x] Rider PWA (`/rider`, scope-limited manifest + single shared service
      worker — see `public/sw.js`'s header for why there is exactly one):
      "Today" dashboard ordered by `delivery_sequence`, delivery detail
      (`tel:` call, Google Maps "navigate by address" link — no maps API key
      used), PIN + cash-collected confirmation, failed-delivery reporting,
      self-service availability (`rider_set_availability`, blocked from going
      unavailable on a date with active bookings).
- [x] GPS tracking: `ping_rider_location` validates the caller actually has a
      dispatched order before accepting any ping, and silently drops any
      claimed order id that is not one of the caller's own dispatched orders
      — never trusts client input for cross-rider/cross-customer exposure.
      `rider_locations` is one row per rider (overwritten, not a history
      log) with RLS scoping a customer's read to their own active dispatched
      order. Foreground-only by design (`LocationSharer.tsx` stops on
      `visibilitychange`/`pagehide` — no background location without a native
      app, which this project does not build). Leaflet + OpenStreetMap tiles
      for the admin, rider-tracking, and customer live-tracking maps.
- [x] Failed delivery / rescheduling: `admin_reschedule_order` bounds the new
      slot to the same day or the next (seafood freshness — raises `22023`
      otherwise), admin-only, reason required. `admin_return_undeliverable`
      never restores `available_g` — it writes sold stock off as wastage
      (`write_off_delivered_stock`), deliberately not reusing `cancel_order`'s
      pre-dispatch restore path.
- [x] Notifications: in-app Supabase Realtime is the channel every workflow
      actually depends on (rider/customer order pages refetch on change,
      same pattern as `OrderRealtimeInbox.tsx`). Firebase Cloud Messaging is
      wired as a fully optional addition (`src/lib/notifications/fcm-client.ts`,
      `src/lib/services/push.ts`) — inert with zero env vars set, verified by
      building with none configured. Cross-profile token access goes through
      two admin-gated RPCs rather than the service-role client, per CLAUDE.md's
      rule against reaching `src/lib/supabase/admin.ts` from request-reachable
      code.
- [x] Tests: `tests/phase3-dispatch.test.ts` — 23 new tests (dispatch,
      PIN lifecycle incl. attempt-lockout persistence on a failed attempt,
      failed-delivery/reschedule/write-off, settlement double-booking
      prevention, GPS cross-rider/cross-customer privacy, rider self-service
      availability). One Phase 2 test updated to use the new audited-exception
      path instead of the closed bypass. 48/48 passing against real local
      Postgres.
- [x] Full `npm run verify` (typecheck + lint + test + build) green, with no
      Firebase credentials present anywhere in the environment.

**Known limitations, by design (not bugs):** GPS sharing is foreground-only
(a PWA has no background-location API without a native wrapper app — not
built here); push notifications require a Firebase project in Phase 4 and
degrade to in-app Realtime with none configured; no payment gateway (COD
only, unchanged from Phase 2) — Razorpay remains Phase 4+ work.

## Final commerce & merchandising completion ✅ complete

Closes out the remaining customer-conversion, merchandising and commercial-
reporting work on top of Phases 1–3, ahead of Phase 4's production hardening.
No new phase number — this is additive completion of Phase 2/3 scope, not a
new backend capability tier.

**Done:**
- [x] Merchandising CMS (`/admin/storefront`): banners with campaign
      scheduling (`start_at`/`end_at`), collections, category imagery — all
      already wired from an earlier pass and reconfirmed working here.
- [x] Seafood combos: `products.is_combo`, `combo_items` (component +
      grams-per-combo), checkout-engine rewrite (`reserve_checkout`/
      `confirm_reservation`/`release_reservation_internal`) so a combo draws
      real, component-level stock from each component's own shared pool,
      locked in the existing documented ascending-`product_id` order even
      when a cart mixes combo and direct lines. `v_variant_availability`
      extended to report a combo's sellable pack count as the minimum across
      its components. A demo combo ("Weekend Seafood Combo") is seeded.
      `tests/combos.test.ts` — 7 tests.
- [x] Free-delivery threshold: admin-configurable via the existing
      `business_settings` table (`free_delivery_threshold_paise`, `null` =
      disabled), applied as a real pricing input inside `reserve_checkout`,
      surfaced to the customer as a live nudge in the cart drawer.
      `tests/free-delivery.test.ts` — 5 tests.
- [x] Cross-sell: `get_frequently_bought_with` — real co-purchase counts from
      `order_items`, not an AI/ML recommendation system, surfaced as a
      "Frequently bought together" rail on the product page.
      `tests/cross-sell.test.ts` — 2 tests.
- [x] Admin analytics (`/admin/analytics`): revenue by day, product
      performance (quantity sold, revenue, real FIFO-batch cost of goods
      sold, gross profit, wastage and wastage cost), all-time summary tiles —
      every figure derived from real `orders`/`order_items`/`stock_movements`/
      `inventory_batches` data, nothing fabricated or estimated.
      `tests/analytics.test.ts` — 3 tests.
- [x] Convenient repeat ordering: `ReorderButton` now also surfaced on the
      order list page (`/account/orders`), not only the order detail page.
- [x] `ASSET_MANIFEST.md` rewritten with exact filenames, dimensions, aspect
      ratios, composition notes, and an image-generation prompt per asset —
      per-product and combo photography, banner campaign creative, and new
      trust-badge iconography, each at its admin or filesystem destination.
- [x] Tests: 70/70 Vitest integration tests, 12/12 Playwright E2E tests, all
      passing against real local Postgres and a real production build.
- [x] Full `npm run verify` (typecheck + lint + test + build) and
      `npm run test:e2e` both green.

**Known limitation found and fixed in this pass:** the customer-facing
"add to cart" quantity cap was derived client-side as
`available_g / pack_weight_g`, re-deriving what `v_variant_availability`
already computes as `packs_available`. For an ordinary product the two are
identical, so this was invisible until a combo product's own (always-zero,
vestigial) `product_stock.available_g` made every combo look permanently
sold out despite real, correctly-computed component stock. Fixed by reading
`packs_available` directly from the view everywhere a maximum purchasable
quantity is computed (`AddToCartPanel`, reorder-line generation), instead of
re-deriving it. No migration needed — the view already had the correct
column; only the three frontend call sites were wrong.

**Known limitations, by design (not bugs):** no Razorpay payment capture
(COD-only, unchanged since Phase 2 — Phase 4+ work); no loyalty/gamification
system and no AI-generated recommendations (explicitly out of scope per
standing project instruction).

## Final visual asset integration ✅ complete

Permanent visual assets (16 files: 6 cutting-option photos, 6 customer
illustrations, 4 decorative textures) were supplied under `public/assets/`
and fully integrated — no code paths left referencing a placeholder for any
of them.

**Done:**
- [x] Cutting-option photography wired into the product customization panel
      (`AddToCartPanel.tsx`): each cutting-preference pill now shows a real
      thumbnail, mapped from `cutting_options.code` via `cuttingOptionImage()`
      (`src/lib/format.ts`) — a static mapping, since the set of cutting
      styles is fixed by migration, not admin-configurable.
- [x] All six customer illustrations wired into their matching UI state:
      empty cart, no order history, no search results, order-placed success,
      out-for-delivery status, and no-saved-address at checkout. `EmptyState`
      (`src/components/ui/surfaces.tsx`) gained an optional `illustration`
      prop for this; every admin-facing empty state is untouched.
- [x] Decorative textures applied in a small number of deliberate places,
      not scattered: `seafood-pattern.webp` is the site's primary background
      texture (tiled, washed with a 93%-opacity ivory layer so text stays
      fully legible everywhere), `coastal-texture.webp` backs the shared auth
      shell, `ocean-wave.webp` backs the `/shop` page's title/search panel.
- [x] Premium trust-badge section (`TrustBadges.tsx`) implemented with
      **Lucide icons only** (`Banknote`, `Clock3`, `Scissors`, `Fish`) — no
      generated image asset required, per explicit instruction. Shown on
      `/shop` and the product detail page. Four real, operational claims
      (COD, slot-based delivery, cleaned to order, sourced same-day), not
      marketing copy for a feature that doesn't exist.
- [x] Admin configurability untouched: every product, category, combo,
      collection and promotional image remains exactly as admin-editable as
      before — the newly integrated assets are static UI chrome (cutting
      styles, empty states, decorative texture, trust icons), never business
      content an admin would otherwise manage.
- [x] `ASSET_MANIFEST.md` updated to mark all 16 assets integrated, with
      their exact file/placement, and to keep only the remaining real
      photography gap (per-product, combo, banner images) as open
      placeholder work with generation prompts.
- [x] Full `npm run verify` (typecheck + lint + test + build) and
      `npm run test:e2e` green after integration; 70/70 Vitest, 12/12
      Playwright.

## Phase 4 — Production Readiness & Launch (not started)

Load/security hardening pass, hosted Supabase migration (local Docker →
Supabase cloud, same migrations), production Google OAuth + SMTP
credentials, automated backup verification, monitoring/alerting, legal pages,
launch checklist.

## SEO & discoverability — code-complete, external config pending

Not a new backend-capability phase — an additive pass over the existing
storefront. See [`SEO_SETUP.md`](./SEO_SETUP.md) for the full external
checklist and 90-day keyword strategy.

**Done:**
- [x] Dynamic, database-driven `sitemap.ts`/`robots.ts` — every active
      category and active+available product appears automatically with a
      real `lastModified`; the transactional/admin surface is disallowed in
      robots.txt as well as per-page `noindex`.
- [x] Dedicated, crawlable category landing pages (`/shop/category/[slug]`)
      replacing query-string-only category browsing; filtered search results
      (`/shop?q=`) are explicitly `noindex`'d as thin/duplicate content.
- [x] Product JSON-LD (`Product`/`Offer`, real price and live stock-derived
      availability), `BreadcrumbList` JSON-LD and a visible breadcrumb trail
      on product and category pages; root-layout `Organization`/`WebSite`
      (with a real site-search `SearchAction`)/`Store` JSON-LD replacing the
      previous, semantically-wrong `SeafoodRestaurant` type.
- [x] Optional admin-editable `meta_title`/`meta_description` overrides on
      products and categories (`20261208000100_catalogue_seo.sql`), with a
      content fallback when unset — never a required field.
- [x] `/checkout` gained the `noindex` directive every other gated route
      already had.
- [x] GA4/GTM ecommerce event tracking (`view_item`/`add_to_cart`/
      `begin_checkout`/`purchase`), consent-gated (Google Consent Mode v2,
      default "denied") and PII-free — inert until `NEXT_PUBLIC_GTM_ID`/
      `NEXT_PUBLIC_GA4_MEASUREMENT_ID` is set.
- [x] IndexNow automation — `saveProduct`/`saveCategory` notify per-URL on
      every active save, plus a `npm run seo:notify-indexnow` script for a
      deploy hook — inert until `INDEXNOW_KEY` is set.
- [x] Google Merchant Center-compatible product feed at
      `/api/feeds/google-merchant`, live now, no fabricated GTIN/MPN/brand.
- [x] Configurable Google/Bing site-verification meta tags
      (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`/`NEXT_PUBLIC_BING_SITE_VERIFICATION`).
- [x] Robots fix: the search-exclusion pattern now matches `q` in any query
      position, not just first; `/shop?category=x` canonicalizes onto
      `/shop/category/x` instead of the generic `/shop`.
- [x] Brand/domain move: `SITE.name` is "Annai Fish World" (matching the PWA
      manifest), `SITE.historicalName` "Annai Fish Stall" preserved as
      `alternateName` and in founder-story copy, domain moved to
      `https://annaifishworld.com`, real street address/pincode added to
      `localBusinessJsonLd()`. Zero remaining `annaifishstall.com` references
      in code.
- [x] New `/delivery-areas` page — real address/hours/zones pulled live from
      `store_profile`/`store_hours`/`delivery_zones` via existing
      `lib/services/delivery.ts` functions, with `Store` JSON-LD enriched
      with real `geo`/`openingHoursSpecification` once an admin sets them.
- [x] Temporarily out-of-stock products no longer 404 or drop out of the
      sitemap (`getStorefrontProduct`/`sitemap.ts` now filter only on
      `is_active`, not `is_available`) — a real, repeating indexability bug
      for daily-catch seafood.
- [x] IndexNow extended to unpublish, slug renames (notifies both old and
      new URL), and the bulk daily-catch publish/unpublish actions.
- [x] Preview-domain indexing prevention — `robots.ts` disallows everything
      when `VERCEL_ENV !== "production"`.
- [x] GA4/GTM excluded from `/admin/*`/`/rider/*` at the script-tag level
      (`AnalyticsGate.tsx`), not just at the event level.
- [x] `payment_method: "cod"` on the GA4 `purchase` event, documenting that
      it means "order placed," not "cash collected."

**Still needs a real external account/credential before it does anything —
see `SEO_SETUP.md` section 2 for the exact steps (no further code changes
needed for any of these):** Search Console/Bing Webmaster verification and
sitemap submission, generating and setting an `INDEXNOW_KEY`, setting a
GTM/GA4 ID, and registering the Merchant Center feed URL once that account
exists.
