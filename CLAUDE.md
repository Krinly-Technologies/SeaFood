# CLAUDE.md — Annai Fish World

Persistent project context for anyone (human or model) working on this codebase
after Phase 1. Read this before touching the database layer or auth.

## What this is

Annai Fish World is a D2C seafood commerce platform extending the existing
"Annai Fish Stall" marketing site (`src/app/page.tsx` and friends — preserved
as-is, do not rebuild it). Phase 1 ("Foundation & Commerce Engine") adds:
identity/roles, catalogue, inventory, delivery zones/slots, and the checkout
reservation foundation. See `PLAN.md` for phase scope and progress.

Business shape that drove every schema decision: one physical store, delivery-
slot-based ordering (not instant delivery), ≤3 delivery personnel, shared
inventory between online orders and manually-entered offline sales, ≤500 daily
active users (so the architecture optimizes for correctness and free-tier cost,
not for scale).

## Phase 2 — Customer Commerce

Adds the actual storefront on top of Phase 1's foundation: live catalogue
browsing (`/shop`), a persisted guest cart (Zustand, `src/lib/cart/store.ts`),
login-gated checkout (`/checkout`), Cash-on-Delivery order placement, coupons,
order history/cancellation (`/account/orders`), and an admin order inbox with
Supabase Realtime (`/admin/orders`). No payment gateway — COD is the only
payment method, by design; Razorpay is still Phase 4+ work. See `PLAN.md`.

## Phase 3 — Operations, Dispatch & Delivery

Adds admin order fulfilment (`/admin/dispatch`, packing labels, reschedule/
return-as-unsellable), deterministic nearest-neighbour rider dispatch, a
rider PWA (`/rider`), live GPS tracking (admin + customer, Leaflet +
Supabase Realtime), PIN-verified delivery completion with an audited admin
exception, and COD settlement. Firebase Cloud Messaging push is wired but
fully optional — every workflow works with it unset. See `PLAN.md`.

## Locked architectural decisions — do not relitigate these

- **`is_admin()` must never be trusted via `current_user` from inside a
  `SECURITY DEFINER` function — use `is_privileged_connection()`'s
  `session_user` + `auth.role()` check instead.** `current_user` becomes the
  function's *owner* (`postgres`, since migrations run as `postgres`) for the
  whole duration of a `SECURITY DEFINER` call, regardless of who actually
  invoked it. Since nearly every admin-gated RPC in this codebase (`confirm_reservation`,
  `cancel_order`, `admin_set_role`, `admin_upsert_delivery_zone`, ...) is itself
  `SECURITY DEFINER`, a naive `current_user in ('postgres', 'service_role')`
  check inside `is_privileged_connection()` was **always true for every caller**
  — a real privilege-escalation bug that shipped in Phase 1 and was only caught
  by a Phase 2 test that called an admin-only RPC as a plain customer and got
  success instead of `42501`. The fix (in `20261202000200_identity.sql`) uses
  `session_user` (never changed by `SECURITY DEFINER`, always `authenticator`
  for any PostgREST-proxied call, `postgres` only for a genuine direct
  connection) plus `auth.role()` (a per-request GUC, same mechanism `auth.uid()`
  uses, also immune to the `SECURITY DEFINER` switch) to detect the service-role
  key. If you add a new helper that needs to know "is this a superuser/service-role
  connection," use this pattern — never `current_user` — and add a test that
  calls the RPC as a plain `customer` session and asserts `42501`, the same way
  `tests/rls.test.ts`'s "privilege escalation via SECURITY DEFINER RPCs" block
  does.
- **Modular monolith.** One Next.js app, one Postgres database. No Prisma, no
  Redis, no Kafka, no microservices, no additional databases. If a future
  phase seems to need one of these, that is a decision for a human to make
  explicitly — do not introduce it unilaterally.
- **Postgres is the authorization boundary**, not the frontend. Row Level
  Security policies plus `SECURITY DEFINER` RPC functions are what actually
  stop an attacker. `src/proxy.ts` (Next 16's renamed middleware) does
  *routing*, not security — it reads JWT claims that can be stale (a
  deactivated session) and exists only to redirect people to a page they can
  use, never to gate data access. The real check for every page is
  `src/lib/auth/dal.ts`'s `requireRole`/`requireAdmin`, which re-reads
  `profiles.is_active` on every call. Never add a rule to the proxy and call a
  route "protected" by it.
- **Integer money and weight.** All amounts are `integer` paise, all weights
  are `integer` grams. Never introduce a `numeric`/`float` column for either —
  the whole reservation/stock system's CHECK-constraint guarantees assume
  integers. Convert at the UI boundary only (`src/lib/format.ts`).
- **One stock pool per product, not per variant.** `product_stock` has a
  single row per `product_id`. A 500 g pack and a 1 kg pack of the same fish
  both draw from that one row (`reserve_checkout`'s `v_need = pack_weight_g *
  quantity`, deducted from the product's `available_g`). Do not add
  per-variant stock — that was the spec's explicit "avoid duplicating
  inventory per variant" requirement, and FIFO batch draw-down
  (`consume_inventory_fifo`) depends on it.
- **Supabase API keys come in two generations; both are accepted, by name,
  nowhere else.** `src/lib/env.ts` resolves `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (current, `sb_publishable_...`, opaque — not a JWT) or
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy JWT — the only form the local
  Supabase CLI stack emits via `npm run env:local`) into one
  `env.NEXT_PUBLIC_SUPABASE_CLIENT_KEY`; `src/lib/env.server.ts` does the same
  for `SUPABASE_SECRET_KEY`/`SUPABASE_SERVICE_ROLE_KEY` into
  `serverEnv().key`. Every Supabase client constructor
  (`src/lib/supabase/{client,server,admin}.ts`, `src/proxy.ts`) reads only
  the resolved value, never the raw env var — so a new call site should do
  the same rather than reading `process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY`
  directly. Never rename a modern key's *value* onto a legacy-named env var
  (or vice versa) to dodge this — that was explicitly rejected in favor of
  real dual support, because the two formats are not interchangeable at the
  byte level (one is a JWT, one is not) even though both are accepted as
  opaque bearer strings by `@supabase/ssr`/`@supabase/supabase-js`.
- **No cron dependency for correctness.** Reservation expiry
  (`expire_stale_reservations`) is swept lazily — at the start of
  `available_delivery_slots()` and `reserve_checkout()` — guarded by
  `pg_try_advisory_xact_lock('afw:expire_reservations')` so concurrent sweeps
  are a no-op rather than a double-release. A scheduled sweep (e.g. a cheap
  periodic Edge Function or GitHub Actions cron hitting an RPC) can be added
  later purely as a latency optimization, never as a correctness requirement.
- **Lock order, to avoid deadlocks under concurrency** (see the header comment
  in `20261202000820_functions_checkout.sql`):
  1. the advisory lock (expiry sweep only)
  2. `checkout_reservations` row (idempotency key insert/lookup)
  3. `delivery_slots` row, `FOR UPDATE`
  4. `product_stock` rows, `FOR UPDATE`, **ascending `product_id`**
  5. `inventory_batches` rows (FIFO draw-down), ordered `(received_at, seq)`

  Any new function touching more than one of these must acquire them in this
  order. `seq bigint generated always as identity` exists on
  `inventory_batches` specifically because `received_at` alone ties within a
  transaction (`now()` is constant inside one transaction) — it is the FIFO
  tiebreaker, not decoration.
- **Impossible cutting options are a database fact, not a UI validation.** The
  composite foreign key `order_items (product_id, cutting_option_id) →
  product_cutting_options (product_id, cutting_option_id)` makes an
  unsupported cut a constraint violation, not an application bug waiting to
  happen. `reserve_checkout` also checks it explicitly first, purely to return
  a readable error message before the FK would reject it.
- **`custom_access_token_hook` must stay `security definer`.** GoTrue calls it
  as `supabase_auth_admin`, a role with no RLS bypass. Without `security
  definer` the function's `SELECT` against `profiles` is silently filtered to
  zero rows by `profiles_select_self_or_admin`, and every session gets the
  `'customer'` claim default regardless of real role — this exact regression
  shipped once during Phase 1 and was only caught by the Playwright admin-login
  smoke test, not by any unit test. If you touch this function, keep the
  `security definer` and re-run `npm run test:e2e`.
- **Never let a client set its own role or `is_active`.** Enforced twice,
  deliberately redundantly: `handle_new_user()` hardcodes `role = 'customer'`
  on signup (never trusts signup metadata), and the `profiles_role_guard`
  BEFORE UPDATE trigger raises `42501` on any role/`is_active` change unless
  `is_admin()`. `admin_set_role()` additionally refuses an admin demoting
  themselves. Do not remove either layer even if the other looks sufficient.
- **No paid infrastructure in Phase 1.** No Twilio/SMS, no WhatsApp Business
  API, no Firebase Phone Auth, no paid Google Maps API, no Redis. Delivery
  confirmation is a hashed, rate-limited, expiring PIN
  (`issue_delivery_pin`/`verify_delivery_pin`), not SMS OTP — that's Phase 3
  work, deliberately deferred. PostGIS does serviceability without a maps API.
- **A failed post-dispatch delivery never reuses `cancel_order()`.**
  `admin_return_undeliverable` moves `product_stock.sold_g → wasted_g` via
  the internal `write_off_delivered_stock` helper and never touches
  `available_g` — the stock already physically left the store. `cancel_order`
  already refuses a `dispatched` order for this reason, but the write-off
  path exists as its own function rather than relying on that refusal, so a
  future edit to `cancel_order` can't accidentally make it reachable
  post-dispatch.
- **`rider_locations` is one row per rider, overwritten on every ping — not
  a history log.** There is no `rider_locations_history` table and none is
  planned; this project does not retain GPS trails beyond the live position.
  `ping_rider_location` validates the caller has a `dispatched` order before
  accepting any ping at all, and independently validates any claimed
  `p_order_id` is actually one of the caller's own dispatched orders
  (silently dropping it otherwise) — never trust a rider's own client to
  say whose delivery a location belongs to.
- **`admin_update_order_status` no longer allows `dispatched → delivered`.**
  That transition must go through `rider_confirm_delivery` (PIN-verified) or
  `admin_force_confirm_delivery` (reasoned, audited exception). Every other
  transition in that function, including the admin's own manual
  `ready_for_dispatch → dispatched` (a deliberate fallback for orders with no
  rider assigned), is untouched. See the SQL header comment in
  `20261204000200_functions_phase3_dispatch.sql` for the full rationale and
  the regression test (`tests/phase2-commerce.test.ts`) that asserts the old
  bypass now fails with `22023`.
- **Cross-profile push-token access never goes through
  `src/lib/supabase/admin.ts`.** `src/lib/services/push.ts` is called from
  Server Actions, which this file's own rule above already forbids for the
  service-role client. Instead, two narrow `SECURITY DEFINER` RPCs
  (`admin_list_push_tokens`, `admin_delete_push_tokens`) gate that access the
  same way every other admin-only operation in this codebase does.
- **Exactly one service worker for the whole app, `public/sw.js`.** The rider
  PWA (manifest scope `/rider`) and the customer's optional push opt-in both
  register this same file rather than each registering their own — see its
  header comment. Firebase Cloud Messaging's background-push handler lives
  inside it too (config delivered via `postMessage` after registration,
  since a static file on disk can't read `NEXT_PUBLIC_FIREBASE_*` itself),
  instead of a second `firebase-messaging-sw.js` competing for the same
  scope.

## Conventions

- **Migrations are append-only and already applied to the committed history.**
  Never edit a migration that has shipped; add a new one. Filenames are
  `YYYYMMDDHHMMSS_description.sql`, applied in order by `supabase db reset`.
- **Every `SECURITY DEFINER` function pins `set search_path = pg_catalog,
  public[, extensions]`** and is granted to the narrowest role that needs it
  (`revoke all from public, anon` then explicit `grant ... to authenticated`
  or similar). Follow this pattern for any new one.
- **Server vs. client boundary:** a module that imports `"server-only"` (every
  file in `src/lib/services/*`, `src/lib/supabase/{server,admin}.ts`) must
  never be imported — not even for a re-exported constant — from a file a
  Client Component pulls in. `delivery-forms.tsx` hit exactly this once by
  importing a plain `DAY_NAMES` array from a `server-only` module; the fix was
  moving the constant to `src/lib/format.ts`, which has no server dependency.
  When in doubt, `npm run build` catches it (Turbopack traces the import
  graph); `npm run dev` does not always.
- **`src/lib/supabase/admin.ts` bypasses RLS entirely.** Its only legitimate
  callers are `scripts/provision-account.ts` and the seed data. Never import
  it from a Server Action, Route Handler, or anything a request can reach.
- **Form actions read `FormData.get()`, which returns `null` — not
  `undefined` — for a field that was never rendered.** `optionalText()` in
  `src/lib/validation/common.ts` uses `.nullish()` specifically because of
  this; a schema built with plain `.optional()` against a raw
  `formData.get(...)` value will reject a legitimately-absent field. Prefer
  `formObject()` (in `src/lib/actions/helpers.ts`), which already normalizes
  this, over hand-rolling the object passed to `safeParse`.
- **Synthetic data is labelled, not hidden.** `supabase/seed.sql` says so in
  its header; test fixtures are named `[TEST] ...` / `zz-test-*` and are never
  deleted by the integration suite (`inventory_batches`/`stock_movements`
  reference products `ON DELETE RESTRICT` — the same rule that protects real
  historical records). Run `npm run db:reset` to clear accumulated test data.

## Where to look

- Business rules and lifecycle states → the domain comments at the top of each
  migration file, especially `20261202000400_inventory.sql`,
  `20261202000500_delivery.sql`, and `20261202000600_commerce.sql`.
  Concurrency correctness → `20261202000820_functions_checkout.sql`'s header.
- Authorization → `src/lib/auth/dal.ts` (the real boundary), `src/proxy.ts`
  (routing convenience only), `supabase/migrations/20261202000900_rls.sql`
  (the actual data boundary).
- Phase roadmap and current status → `PLAN.md`.
- Local setup, commands, troubleshooting → `README.md`.
