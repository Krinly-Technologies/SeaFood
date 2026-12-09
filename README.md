# Annai Fish World

A D2C seafood commerce platform, built on top of the existing Annai Fish
Stall marketing site. Phase 1: identity & roles, catalogue, inventory,
delivery zones/slots, and the checkout reservation foundation. Phase 2: the
customer storefront, cart, Cash-on-Delivery checkout, coupons, order
history/cancellation/reorder, and the admin order inbox. Phase 3: admin
dispatch, the rider PWA, live GPS tracking and COD settlement. A final
commerce/merchandising completion pass on top of all three adds a
merchandising CMS (banners, collections, category imagery), seafood combos
with real component-level inventory deduction, a free-delivery threshold,
"frequently bought together" cross-sell, and admin revenue/profitability
analytics. A final visual-integration pass wires real cutting-option
photography, customer-state illustrations, decorative textures and a
Lucide-icon trust-badge section throughout the storefront — see
[`ASSET_MANIFEST.md`](./ASSET_MANIFEST.md) for exactly what's final versus
still a placeholder, [`PLAN.md`](./PLAN.md) for the full roadmap, and
[`CLAUDE.md`](./CLAUDE.md) for the architectural decisions behind it.

Runs entirely on free, local infrastructure: no paid API keys, no cloud
services, no third-party messaging are required for development.

## Prerequisites

- Node.js 22+
- Docker Desktop (running) — the Supabase CLI runs Postgres, Auth, Storage
  and Studio as containers
- npm

## First-time setup

```bash
npm install
npm run db:start      # pulls/starts the local Supabase stack (first run is slow)
npm run env:local      # writes .env.local from the running stack's own keys
npm run db:reset        # applies all migrations + loads synthetic seed data
npm run dev
```

Open <http://localhost:3000> for the marketing site, <http://localhost:3000/shop>
for the storefront, <http://localhost:3000/admin/login> for the admin portal.

Local service URLs (also printed by `npm run db:status`):

| Service               | URL                                                       |
| --------------------- | --------------------------------------------------------- |
| App                   | http://localhost:3000                                     |
| Supabase Studio       | http://127.0.0.1:54423                                    |
| Mailpit (local email) | http://127.0.0.1:54424                                    |
| Postgres              | `postgresql://postgres:postgres@127.0.0.1:54422/postgres` |

Ports are offset into the 544xx range in `supabase/config.jsonc` so this
project can run alongside another local Supabase project without conflict.

## Development login accounts

Seeded by `supabase/seed.sql` (password for all: `DevPassword123`):

| Role     | Email                 | Portal                                                                                   |
| -------- | --------------------- | ---------------------------------------------------------------------------------------- |
| Admin    | `admin@annai.test`    | `/admin/login`                                                                           |
| Customer | `customer@annai.test` | `/login`                                                                                 |
| Delivery | `rider@annai.test`    | `/rider/login` (RIDER1)                                                                  |
| Delivery | `rider2@annai.test`   | `/rider/login` (RIDER2)                                                                  |
| Delivery | `rider3@annai.test`   | `/rider/login` (RIDER3 — three riders so dispatch load-balances across more than a pair) |

These are synthetic, local-only accounts — `admin.test` is a non-resolving
TLD reserved for exactly this purpose. There is no public registration for
admin or delivery accounts, in production or locally; provision additional
ones with:

```bash
npm run provision -- --role admin --email ops@example.com --name "Ops Lead"
npm run provision -- --role delivery --email rider2@example.com --name "Rider Two" \
                     --code RIDER2 --capacity 5
```

Omit `--password` and a strong one is generated and printed once. This
script uses the service-role key (from `.env.local`) and is meant to be run
from a trusted machine, never exposed as an app feature.

## Rider PWA

`/rider` is installable (manifest + a single service worker, `public/sw.js` —
see its header comment for why there is exactly one). To try the install
flow locally: open `/rider/login` on a phone on the same network as your dev
machine (or Chrome DevTools' mobile emulation), sign in as `rider@annai.test`,
then use the browser's "Add to Home Screen" / install prompt.

GPS sharing (`src/components/rider/LocationSharer.tsx`) only activates once a
rider has an order `dispatched` to them, and only while the tab is in the
foreground — there is no background-location API available to a PWA without
a native wrapper app, which this project does not build. Grant location
permission when prompted; Chrome DevTools can simulate a position via
Sensors → Location if you don't want to carry a phone around.

Push notifications (new assignment, out for delivery) are fully optional —
see the Firebase section below. With no Firebase env vars set, the rider and
customer apps both work exactly as before; only in-app Supabase Realtime
notifications fire.

## Commands

| Command                        | What it does                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `npm run dev`                  | Start the Next.js dev server (Turbopack)                                                        |
| `npm run build`                | Production build                                                                                |
| `npm run start`                | Run the production build                                                                        |
| `npm run typecheck`            | `next typegen` + `tsc --noEmit`                                                                 |
| `npm run lint`                 | ESLint                                                                                          |
| `npm run test`                 | Vitest integration tests against the **real** local Postgres — requires the stack to be running |
| `npm run test:e2e`             | Playwright smoke tests (builds and serves the app on port 3100)                                 |
| `npm run verify`               | typecheck + lint + test + build — what CI runs                                                  |
| `npm run db:start` / `db:stop` | Start/stop the local Supabase stack                                                             |
| `npm run db:reset`             | Recreate the database, apply all migrations, load seed data                                     |
| `npm run db:status`            | Print local service URLs and keys                                                               |
| `npm run db:types`             | Regenerate `src/lib/supabase/database.types.ts` from the local schema                           |
| `npm run db:backup`            | Manual backup (see below)                                                                       |
| `npm run env:local`            | (Re)write `.env.local` from the running stack                                                   |
| `npm run provision`            | Create an admin or delivery account                                                             |

## Migrations

Versioned SQL in `supabase/migrations/`, applied in filename order. To add
one:

```bash
npx supabase migration new <description>
# edit the generated file
npm run db:reset   # applies it against a clean database + seed
```

Never edit a migration that has already shipped — add a new one instead.
Each migration file's header comment explains the domain it covers; see
`CLAUDE.md` for the cross-cutting rules (lock order, money/weight units,
`security definer` conventions) that every new one needs to follow.

After schema changes, regenerate TypeScript types:

```bash
npm run db:types
```

## Testing

Two layers, both required to pass before Phase 1 is considered done:

- **`npm run test`** — Vitest integration tests (`tests/`) that talk to the
  real local Postgres instance via `pg` and to real signed-in Supabase
  sessions via `@supabase/supabase-js`. These are not mocked: they prove the
  actual database transactions are correct — concurrent checkout cannot
  oversell stock or overbook a slot, a retried request cannot double-deduct,
  several pack sizes of one product share its stock pool, an impossible
  cutting option is rejected, an expired reservation safely releases its
  hold, and RLS actually blocks a customer from reading admin-only tables or
  changing their own role or calling an admin-only RPC. Phase 2 adds coupon
  validation/redemption, cancellation restoring stock and slot capacity, the
  Cash-on-Delivery outstanding-order cap, and admin order-status progression
  (`tests/phase2-commerce.test.ts`). The final completion pass adds component-
  level combo stock deduction (`tests/combos.test.ts`), the free-delivery
  threshold (`tests/free-delivery.test.ts`), real-co-purchase cross-sell
  (`tests/cross-sell.test.ts`), and revenue/COGS/profitability analytics
  (`tests/analytics.test.ts`). Requires `npm run db:start` (and ideally
  `db:reset` for a clean seed) first.
- **`npm run test:e2e`** — Playwright smoke tests (`e2e/`) against a real
  production build: the marketing page renders without regression, each
  unauthenticated role is redirected to the right login, and an authenticated
  admin session actually reaches the dashboard while a customer session
  cannot. Builds the app and serves it on port 3100 automatically.

CI (`.github/workflows/ci.yml`) runs both, against a disposable Supabase
stack it starts itself — no secrets, no hosted project required.

## Troubleshooting

- **`ECONNREFUSED` from the test suite / `supabase status` fails** — Docker
  isn't running, or the stack isn't started. `npm run db:start`.
- **Port already in use** — another project's Supabase stack is likely
  running on the default ports. This project uses 544xx; check
  `supabase/config.jsonc` if you've changed it, or stop the other stack.
- **Admin/rider login redirects to `/` after a seemingly successful
  sign-in** — two known causes, both leaving the JWT's `app_role` claim
  missing or wrong:
  - In development, this once meant `custom_access_token_hook()` lost its
    `security definer` and got its `profiles` lookup filtered to zero rows
    by RLS. See `CLAUDE.md` for the explanation; `npm run test:e2e` and
    `tests/auth-claims.test.ts` catch it.
  - **On a freshly deployed hosted project, this instead usually means the
    Custom Access Token Hook was never enabled in that project's own
    Supabase dashboard** (Authentication → Hooks) — a one-time, per-project
    dashboard toggle that `supabase db push` cannot set for you, separate
    from the function and its grants existing in the database (see
    `DEPLOYMENT.md` §3 step 4). `src/proxy.ts` now treats a missing
    `app_role` claim as "unknown, defer to the real check" rather than
    "definitely not an admin," so this no longer locks a real admin out —
    but the hook should still be enabled, since without it every admin page
    load does an extra `profiles` round trip instead of trusting the JWT.
    `tests/proxy-role-guard.test.ts` covers the routing fix directly.
- **Seed fails with a GoTrue "Database error querying schema" on sign-in
  after editing `auth.users` directly in seed data** — several `auth.users`
  token columns (`confirmation_token`, `recovery_token`,
  `email_change_token_new`, `email_change`) have no column default in this
  GoTrue schema version and must be set to `''` explicitly, or GoTrue's Go
  driver fails to scan the `NULL`. See the comment above the `auth.users`
  insert in `supabase/seed.sql`.
- **A page fails to build with a `server-only` / `next/headers` import
  error** — a Client Component is importing something from a module that
  imports `"server-only"` (directly or transitively), even just a plain
  constant. Move the shared value to a module with no server dependency
  (e.g. `src/lib/format.ts`) instead of importing it from
  `src/lib/services/*`.

## Backup and restore (local free tier)

The Supabase free plan does not include automatic backups. Manual procedure:

```bash
npm run db:backup                 # dumps schema + data from the local stack
npm run db:backup -- --linked     # dumps from a linked hosted project instead
```

Writes timestamped `schema.sql`/`data.sql` pairs into `./backups` (gitignored
— these contain real data once linked to a hosted project). Restore
(destructive — replaces the target database's contents):

```bash
psql "$DATABASE_URL" -f backups/<stamp>-schema.sql
psql "$DATABASE_URL" -f backups/<stamp>-data.sql
```

Schedule this (e.g. a nightly GitHub Actions cron hitting `--linked`, writing
the dump to private storage) before going live — it is not automatic.

## Production deployment

Scope-frozen, Vercel + the existing hosted Supabase project: see
[`DEPLOYMENT.md`](./DEPLOYMENT.md) for the exact, ordered commands (schema
migration, storage/auth setup, admin/rider provisioning, Vercel config,
Resend SMTP, rollback) and [`CLIENT_HANDOVER.md`](./CLIENT_HANDOVER.md) for
ownership, day-to-day operation and credential rotation. Production
structural/reference data (currently just `cutting_options`) that nothing
else can create is bootstrapped by `supabase/production_bootstrap.sql` —
never `supabase/seed.sql`, which is dev/test-only and must never run against
a production database.

## SEO

The brand is **Annai Fish World** (`https://annaifishworld.com`; formerly
Annai Fish World), delivering within 5 km of its Mambakkam, Chennai store —
see `src/lib/site.ts`'s `SITE` constant for the single source of truth on
name/address/phone/delivery radius.

Dynamic sitemap (`/sitemap.xml`), robots rules (including automatic
preview-deployment blocking), a hyperlocal `/delivery-areas` page (real
address/hours/zones from the database), per-product/category metadata,
canonical URLs, JSON-LD (`Organization`/`WebSite`/`Store`/`Product`/
`BreadcrumbList`), GA4/GTM ecommerce event tracking (consent-gated,
PII-free, excluded from `/admin` and `/rider`), IndexNow publish
notifications (covering create/update/unpublish/rename/bulk-publish), a
Google Merchant Center feed (`/api/feeds/google-merchant`) and configurable
Search Console/Bing verification tags are all implemented and
build-verified. The analytics/IndexNow/Merchant pieces are wired but inert
until you set their env vars — see [`SEO_SETUP.md`](./SEO_SETUP.md) for the
exact external-account steps each one still needs, the local
competitor/keyword research, the Google Business Profile kit, and the
90-day hyperlocal plan.

## External configuration required before a commercial launch

None of the following is configured with real credentials in this
repository, and none is required for local development:

- **Google OAuth** (production customer sign-in) — create an OAuth client in
  Google Cloud Console, then set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`
  and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` as environment variables
  wherever Supabase itself runs (local CLI reads them via the `env(...)`
  substitution in `supabase/config.jsonc`; a hosted project sets the
  equivalent provider config in the Supabase dashboard). The provider stays
  disabled until both are present — email/password sign-in always works.
- **Production SMTP** — a hosted Supabase project's dashboard (Authentication
  → Email) needs a real SMTP provider configured for password reset and
  confirmation email to leave the Mailpit sandbox. Nothing in this repo
  assumes one exists.
- **Hosted Supabase project** — Phase 1 runs entirely against the local CLI
  stack. Moving to a hosted free-tier project is `supabase link` +
  `supabase db push` (the same versioned migrations, no changes needed) —
  deferred to Phase 4 per `PLAN.md`.
- **Vercel Hobby tier is for eligible non-commercial development only** — do
  not assume it is permitted once this is a commercial launch; use a paid
  Vercel plan or a standard Docker-based Next.js host instead. Nothing here
  is Vercel-specific: `npm run build && npm run start` runs anywhere Node 22
  does.
- **Razorpay** (payment capture) — Phase 4+ work. Cash on Delivery is the
  only payment method through Phase 3, by design. The reservation/order
  foundation a payment gateway would plug into is implemented and tested now
  (`reserve_checkout`/`confirm_reservation`, now coupon-aware), but no
  payment gateway credentials or webhook endpoint exist yet.
- **Firebase Cloud Messaging** (optional push, on top of the in-app Realtime
  notifications every workflow already depends on) — create a Firebase
  project, add a Web app to it, and generate a service account key. See
  `.env.example`'s Firebase sections for the exact variable names, which
  console screen each comes from, and which half is public vs. server-only.
  With none of this set, `requestFcmToken()` and `sendPushToProfile()` both
  no-op cleanly — verified by this project's own `npm run build`/`npm run
test`, which run with zero Firebase credentials present.
