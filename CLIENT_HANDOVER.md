# Client handover — Annai Fish World

What you own, where it lives, and exactly what to do for routine operation,
credential rotation, and disaster recovery. Written for whoever holds these
accounts day to day — not a developer audience.

## Ownership — what must stay under your control

| Asset | Where | Ownership note |
|---|---|---|
| Source code | A **private** GitHub repository | Stays permanently under your GitHub account/organization. No step in this project's deployment requires transferring or sharing repository ownership. |
| Database, Auth, Storage, Realtime | Your existing hosted Supabase project | You hold the Supabase account. A developer needs, at most, the project's `DATABASE_URL`/keys to deploy — never your Supabase account login itself. |
| Hosting | Vercel (your account, paid plan — see `DEPLOYMENT.md` §5) | Your Vercel account owns the project; a developer can be added as a collaborator without owning the account. |
| Domain + DNS | Your registrar, once purchased | Keep registrar login and renewal payment method under your own control. |
| Email sending | Resend | Your Resend account; the API key it issues is what Supabase uses to send mail — see rotation below. |
| Google OAuth client | Your Google Cloud Console project | Already created; credentials collected in `.env`. |
| Firebase project (optional push) | Your Firebase console account | Already created; credentials collected in `.env`. |

**If a developer relationship ends:** revoke their access to Vercel,
Supabase, GitHub (remove as collaborator — ownership was never transferred),
and rotate every secret below. Nothing in this app's design requires any
external party to retain access after that.

## What is already done vs. what still needs you

**Already prepared in this codebase** (verified — `npm run typecheck`,
`npm run lint`, `npm run test` [70/70], `npm run build` all pass):

- Full application functionality (storefront, checkout, admin, dispatch,
  rider app) — scope frozen, no further feature work.
- Production-ready support for Supabase's current API key format
  (`sb_publishable_...` / `sb_secret_...`), alongside the legacy format
  local development still uses — no source change needed to move between
  them.
- A schema-only migration path (`supabase db push`) that never touches your
  real data with synthetic/test rows.
- A separate, idempotent bootstrap script
  (`supabase/production_bootstrap.sql`) for the one piece of structural
  reference data (cutting styles) nothing else creates.

**Still needs you, in this order** (exact commands in `DEPLOYMENT.md`):

1. Approve and run `supabase db push` against your hosted project.
2. Approve and run `supabase/production_bootstrap.sql` once.
3. Sign in as a real admin and fill in store settings, delivery zones, and
   at least one real product — the database starts genuinely empty.
4. Approve and run real admin/rider account provisioning.
5. Approve creating the Vercel project (paid plan) and connecting the repo.
6. Purchase your domain, then configure Resend SMTP and point DNS.
7. Register the Google OAuth redirect URI once you know your real Supabase
   project ref (exact URI in `DEPLOYMENT.md` §7).

None of steps 1–7 has been performed on your behalf — each mutates a real
account or costs money, so each waits on your explicit go-ahead.

## Day-to-day operation

- **Admin portal:** `/admin/login` — manage catalogue, inventory, orders,
  dispatch, delivery zones, coupons, storefront banners, settings.
- **Rider app:** `/rider/login` — each delivery person signs in on their own
  phone; install via "Add to Home Screen" for the full PWA experience (see
  `README.md` § Rider PWA).
- **Creating more admin/rider accounts later:** same `npm run provision`
  command as initial setup (`DEPLOYMENT.md` §4) — run it yourself, or have a
  developer run it, from a machine with your hosted project's secret key.
  There is no in-app signup for either role, by design.
- **Backups:** `npm run db:backup -- --linked` dumps the live database.
  Nothing does this automatically yet — either run it manually on a
  schedule, or have a developer wire up a scheduled job (e.g. GitHub
  Actions cron) per `DEPLOYMENT.md` § Backup and rollback.

## Credential rotation

Rotating any of these requires updating an environment variable in Vercel
(and, where noted, regenerating the credential in its own dashboard first).
**No source code change is ever required** — this was specifically verified
in this pass.

| Credential | To rotate | Then |
|---|---|---|
| Supabase publishable/secret key | Supabase dashboard → Project Settings → API Keys → regenerate | Update `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY` in Vercel, redeploy |
| Supabase database password | Supabase dashboard → Project Settings → Database → Reset password | Update `DATABASE_URL` wherever it's used (backup script, your own shell) — not needed by Vercel itself |
| Google OAuth client secret | Google Cloud Console → Credentials → your OAuth client → reset secret | Update `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in the **Supabase dashboard** (not Vercel — this one is read by Supabase, not the app) |
| Resend API key | Resend dashboard → API Keys → revoke old, create new | Update the SMTP password field in Supabase dashboard → Authentication → Emails → SMTP Settings |
| Firebase service account key | Firebase console → Project Settings → Service Accounts → generate new key, revoke old | Update `FIREBASE_ADMIN_CLIENT_EMAIL` / `FIREBASE_ADMIN_PRIVATE_KEY` in Vercel, redeploy |
| An admin's or rider's own password | They use "Forgot password" on `/login`/`/admin/login`/`/rider/login` (once Resend SMTP is live) | No code or env change |

Rotate on a leaving-developer event, a suspected leak, or on whatever
routine schedule you prefer — none of this project's correctness depends on
any one of these staying fixed.

## Disaster recovery

See `DEPLOYMENT.md` § Backup and rollback for the exact commands. Summary:

- **Bad deploy (code):** Vercel dashboard → Deployments → promote the last
  good one. Instant, does not touch data.
- **Bad migration (schema):** write and push a new migration that reverses
  it — migrations are never edited in place.
- **Data loss/corruption:** restore the most recent `npm run db:backup`
  dump. This replaces all data since that backup, so only do this as a last
  resort, and only with someone who can run `psql` confirming first.
- **Lost admin access:** anyone who still holds the hosted project's secret
  key can run `npm run provision -- --role admin ...` to create a new admin
  account without touching the database directly.

## Who to contact for what

Fill in once you've decided who holds ongoing operational responsibility —
intentionally left blank here rather than guessed.

| Area | Contact |
|---|---|
| Hosting / deploys (Vercel) | |
| Database / Supabase | |
| Domain / DNS | |
| Email (Resend) | |
| Application bugs / changes | |
