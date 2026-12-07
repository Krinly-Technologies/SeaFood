# Deployment — Annai Fish World

Exact, ordered steps for a production launch on the intended stack: Vercel
(Next.js hosting), the existing hosted Supabase project (Postgres, Auth,
Storage, Realtime), existing Google OAuth + Firebase credentials, and Resend
for SMTP once a domain is purchased.

**Nothing in this document has been run against production.** Every step
below is either read-only or requires you to execute it yourself (in the
Vercel/Supabase/Google/Resend dashboards, or from your own terminal with
`supabase login`). See `CLIENT_HANDOVER.md` for ownership and rotation.

## 0. What's already true, and what this checklist does not cover

- Local development is untouched and isolated from production — `.env.local`
  keeps using the local Supabase CLI stack's legacy key names
  (`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), confirmed
  working by `npm run verify` after every change in this pass.
- `supabase/seed.sql` is dev/test-only. It is loaded only by
  `supabase db reset`, never by `supabase db push`. **It must never be run
  against the hosted project.**
- `supabase/production_bootstrap.sql` is the production equivalent for the
  one table nothing else can create (`cutting_options`) plus a few
  informational `business_settings` defaults. See its header comment.

## 1. Environment variables — exact names for this stack

The app now accepts **either** generation of Supabase key by name (see
`src/lib/env.ts` / `src/lib/env.server.ts`); for a hosted project, use the
modern names — do not rename a modern key value onto a legacy name:

| Variable | Value source | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase dashboard → Project Settings → API Keys → Publishable key | `sb_publishable_...` — NOT a JWT |
| `SUPABASE_SECRET_KEY` | Supabase dashboard → Project Settings → API Keys → Secret key | `sb_secret_...` — NOT a JWT. Server-only, never `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | Your real domain once purchased | e.g. `https://annaifishworld.com` |
| `DATABASE_URL` | Supabase dashboard → Project Settings → Database → Connection string | Only used by `tests/` and `scripts/backup.ts` — not required on Vercel itself unless you run backups from a Vercel Cron/Function, which this project does not do |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `..._SECRET` | Google Cloud Console (already collected, in `.env`) | Set in the **Supabase dashboard**, not Vercel — see §5 |
| `NEXT_PUBLIC_FIREBASE_*` (7 vars) + `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Firebase console (already collected, in `.env`) | Optional — push no-ops cleanly if unset |
| `FIREBASE_ADMIN_PROJECT_ID` / `_CLIENT_EMAIL` / `_PRIVATE_KEY` | Firebase console (already collected, in `.env`) | Optional, server-only |

Already verified in this pass: `.env.hosted` holds exactly the first four
rows above, correctly named (the `SUPABASE_SERVICE_ROLE_KEY` name it
previously held a modern secret-key value under has been corrected to
`SUPABASE_SECRET_KEY` — no other value changed).

**Action for you:** in Vercel's dashboard → Project → Settings →
Environment Variables, add every variable above (Production environment)
using the values from `.env.hosted` + `.env`. I have not done this — it
requires your Vercel project to exist and your explicit go-ahead.

## 2. Hosted Supabase connectivity + migration history — read-only check

This sandbox has no outbound DNS/network access to `*.supabase.co`, so I
could not run this myself. Run it yourself (it is entirely read-only):

```bash
# Confirms the database is reachable and its wall-clock time
psql "$DATABASE_URL" -c "select current_database(), now();"

# Authenticate the CLI (interactive browser login; one-time)
npx supabase login

# Link this repo to the hosted project (read-only — records the project ref locally)
npx supabase link --project-ref <your-project-ref>

# Compare local migration files against what's actually applied remotely —
# read-only, makes no change
npx supabase migration list --linked
```

`migration list --linked` prints a table with a `local` and a `remote`
column per migration timestamp. Before your first `db push`, the `remote`
column will be empty for every row — that confirms the hosted project has no
schema yet (expected for a fresh project) rather than a partially-applied or
drifted one. If any `remote` entries already exist, stop and tell me what
they are before proceeding to §3 — a partially-migrated database needs a
different procedure than a fresh one.

## 3. Schema-only migration, storage, and hosted auth setup

```bash
# Applies every migration in supabase/migrations/, in order. Schema only —
# this does NOT run supabase/seed.sql and does NOT touch any existing data.
npx supabase db push

# Confirms every migration is now applied remotely
npx supabase migration list --linked
```

This single command also provisions both storage buckets
(`product-images`, `storefront-images`) and every RLS policy — both are
created by `insert into storage.buckets (...)` / `create policy (...)`
statements inside the migrations themselves, not by separate dashboard
clicks.

**Hosted authentication setup** (dashboard-only — no env var or migration
does this):

1. Supabase dashboard → Authentication → URL Configuration: set **Site URL**
   to your real domain (`https://annaifishworld.com`) and add it (plus any
   Vercel preview-deployment pattern you want to allow, e.g.
   `https://*-your-team.vercel.app`) to **Redirect URLs**.
2. Supabase dashboard → Authentication → Sign In / Providers → Google:
   paste the existing `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` /
   `..._SECRET` from `.env` here, and enable the provider. The redirect URI
   Google needs (see §5) is shown on this same dashboard screen.
3. Supabase dashboard → Authentication → Emails → SMTP Settings: leave
   disabled until Resend is configured (§5) — password reset/confirmation
   email stays sandboxed on Supabase's own default sender until then, which
   is fine for a soft-launch but should not be considered production-ready
   messaging.
4. **Supabase dashboard → Authentication → Hooks → Custom Access Token:**
   enable it and point it at `public.custom_access_token_hook`. **This step
   is easy to miss** — `supabase db push` creates the function and grants it
   to `supabase_auth_admin` (see `20261202000200_identity.sql`), but it does
   not and cannot flip this dashboard toggle; the function existing in the
   database and GoTrue actually calling it on every token issuance are two
   separate activations. Skipping this step is a confirmed real-world
   failure mode: every session's JWT then carries no `app_role`/
   `account_active` claim at all, and `src/proxy.ts`'s optimistic route
   guard — seeing no claim — redirected a genuine admin straight back to the
   public landing page after a correct sign-in, even though
   `requireAdmin()` (`src/lib/auth/dal.ts`, the actual authorization
   boundary) would have let them through just fine. `src/proxy.ts` now
   defers to that real check instead of bouncing on a missing claim, so a
   skipped hook no longer locks admins out — but the hook should still be
   enabled, since without it every page does one extra `profiles` round
   trip instead of trusting the JWT. Confirm it worked by signing in as a
   real admin and checking that `/admin` loads directly (see §9).

Then run the bootstrap script once:

```bash
psql "$DATABASE_URL" -f supabase/production_bootstrap.sql
```

(See its header comment for exactly what it does and does not insert.)

## 4. Admin and rider provisioning

**Never** use the seeded `admin@annai.test` / `rider@annai.test` accounts in
production — they do not exist in a `db push`-only database anyway (they are
created only by `supabase/seed.sql`). Create real accounts instead, from a
trusted machine, pointed at the hosted project's credentials:

```bash
# One-time: set these in your shell (or a local .env.production you never commit)
export NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
export SUPABASE_SECRET_KEY=<the secret key from .env.hosted>

npm run provision -- --role admin --email you@yourdomain.com --name "Your Name"
npm run provision -- --role delivery --email rider1@yourdomain.com --name "Rider One" \
                     --code RIDER1 --capacity 5
```

Omit `--password` and a strong one is generated and printed once — copy it
immediately, it is not shown again. `scripts/provision-account.ts` now
accepts either `SUPABASE_SECRET_KEY` (modern) or `SUPABASE_SERVICE_ROLE_KEY`
(legacy); use the modern name for the hosted project.

I have not run this — it creates a real account and needs your explicit
go-ahead plus the real email address(es) you want provisioned.

## 5. Vercel deployment configuration

No framework-specific config file is needed — Next.js 16 is Vercel's
zero-config framework preset, and nothing in this codebase is Vercel-specific
(`npm run build && npm run start` runs identically anywhere Node 22 does, per
`README.md`). Exact steps:

1. **Do not use the Hobby plan** for a commercial launch (Vercel's terms
   restrict Hobby to non-commercial use) — select a paid plan (Pro or
   above) when creating the project.
2. Import the GitHub repository into Vercel (Vercel → Add New → Project →
   import from GitHub). Framework preset: Next.js (auto-detected). Build
   command: `next build` (default). Output: default. Node version: 22.x.
3. Add every environment variable from §1 under Production (and, if you
   want preview deployments to work against the same hosted Supabase
   project, under Preview too).
4. Add your real domain under Project → Settings → Domains once purchased,
   then point its DNS per Vercel's instructions (A/CNAME records Vercel
   shows you after you add the domain — specific records depend on your
   registrar).
5. Deploy. I have not created or connected a Vercel project — this needs
   your Vercel account and explicit approval before the first deploy.

## 6. Resend SMTP (after domain purchase)

1. Buy the domain (your choice of registrar).
2. Resend dashboard → Domains → Add Domain → follow its DNS verification
   steps (TXT/CNAME records at your registrar — exact records are generated
   per-domain by Resend, shown on that screen).
3. Resend dashboard → API Keys → create one scoped to "Sending access" only.
4. Supabase dashboard → Authentication → Emails → SMTP Settings → enable
   custom SMTP:
   - Host: `smtp.resend.com`
   - Port: `465` (SSL) or `587` (STARTTLS)
   - Username: `resend`
   - Password: the Resend API key from step 3
   - Sender email: an address on your verified domain (e.g.
     `no-reply@annaifishworld.com`)
   - Sender name: `Annai Fish World`
5. Send a test password-reset email from the live site and confirm it
   arrives from your domain, not Supabase's sandbox sender.

## 7. Google OAuth redirect — exact URI to register

Google Cloud Console → APIs & Services → Credentials → your OAuth client →
Authorized redirect URIs → add:

```
https://<project-ref>.supabase.co/auth/v1/callback
```

(The existing client ID/secret in `.env` are reused — nothing about the
credential itself changes, only this redirect URI needs confirming/adding
once you know the real project ref.)

## 8. Firebase (optional push) — nothing new needed

Every Firebase env var in `.env` is already in the exact shape
`src/lib/notifications/*` and `src/lib/services/push.ts` expect. Copy them
into Vercel's environment variables (§1) if you want push notifications
live at launch; omit them if you want to defer push to later — the app
builds and runs identically either way, per `README.md`.

## 9. Post-deploy smoke check (manual, read-only)

After the first deploy and before announcing the site:

1. Open the live URL — marketing page renders.
2. `/admin/login` → sign in with the real admin account from §4 → confirm
   the dashboard loads (catches the `custom_access_token_hook` regression
   class described in `CLAUDE.md`/`README.md` Troubleshooting).
3. `/admin/settings` → save the real store profile + hours (required — see
   `production_bootstrap.sql`'s header comment on why checkout stays
   non-functional until this exists).
4. `/admin/delivery` → create at least one real delivery zone + slot
   template.
5. `/admin/catalogue` → add at least one real product.
6. As a second, non-admin browser session: sign up, add that product to
   cart, reach `/checkout`, place a Cash-on-Delivery order end to end.
7. `/admin/orders` → confirm the order appears via Realtime.

## Backup and rollback

Unchanged from `README.md`'s existing procedure, now pointed at the hosted
project:

```bash
npm run db:backup -- --linked      # dumps schema + data from the hosted project
```

Writes timestamped `schema.sql`/`data.sql` into `./backups` (gitignored).
Schedule this (e.g. a nightly GitHub Actions cron job with the hosted
project's `DATABASE_URL` as a repository secret, writing the dump to private
storage you control) — Supabase's free/standard tier does not back this up
for you automatically.

**Rollback a bad migration:** migrations are append-only — never edit a
shipped one. To undo a bad change, write a new migration that reverses it
(e.g. a new `DROP COLUMN`/`ALTER`) and `db push` that, same as any other
change. To restore from a backup (destructive — replaces all data):

```bash
psql "$DATABASE_URL" -f backups/<stamp>-schema.sql
psql "$DATABASE_URL" -f backups/<stamp>-data.sql
```

**Rollback a bad Vercel deploy:** Vercel dashboard → Deployments → select
the last known-good deployment → "Promote to Production". This does not
touch the database — only the app code — so it is safe even mid-incident.

## Credential rotation

See `CLIENT_HANDOVER.md` § Credential rotation for the exact steps per
credential (Supabase keys, Google OAuth secret, Firebase service account,
Resend API key) — rotation never requires a source-code change, only an
updated Vercel environment variable (and, for the Supabase secret key, a
dashboard-side regenerate).
