-- Annai Fish World · Explicit database privileges
--
-- Why this migration exists: a hosted-project permission audit found
-- `categories`, `collections` and `products` (and, by the same mechanism,
-- every other table in `public`) carrying only REFERENCES/TRIGGER/TRUNCATE
-- for `anon`, `authenticated` and `service_role` — SELECT and the other
-- verbs the application actually needs were missing. This codebase has never
-- once issued its own `grant select/insert/update/delete on public.<table>`
-- statement (confirmed by grepping every prior migration) — every table
-- grant it has ever had came from Supabase's own platform-level bootstrap
-- (`alter default privileges ... grant all on tables to anon, authenticated,
-- service_role`, run once per project outside this repo's migrations). Local
-- `db reset` and this one hosted project evidently ended up with different
-- bootstrap state, the same category of local/hosted divergence already
-- diagnosed for PostGIS's `search_path` in `20261204000100`. Rather than
-- depend on that bootstrap again, this migration makes every grant this app
-- needs — and only those — explicit and re-creatable from this file alone.
--
-- Nothing here changes what any role is actually allowed to *do*: RLS
-- (`20261202000900_rls.sql` and every later migration's own policies) is
-- still the real authorization boundary per CLAUDE.md — a GRANT only decides
-- whether a role may attempt a statement at all; RLS's USING/WITH CHECK
-- clauses decide which rows. This migration's grants are derived by reading
-- every `create policy` in this codebase and granting a role exactly the SQL
-- verb(s) it has any policy for, nothing more — so a role that could not act
-- on a row before this migration still cannot, and a role that previously
-- could not even attempt the statement (and so saw "permission denied",
-- 42501, rather than RLS's empty-result/"violates row-level security") now
-- reaches the RLS check it was always supposed to reach.
--
-- `TRUNCATE`, `TRIGGER` and `REFERENCES` are deliberately never re-granted to
-- `anon` or `authenticated` below. Nothing in this application uses any of
-- the three, and unlike `SELECT`/`INSERT`/`UPDATE`/`DELETE` none of them is
-- covered by RLS at all (`TRUNCATE` in particular bypasses row security
-- entirely) — so leaving them in place would be a real, unused attack
-- surface this migration removes for free.
--
-- `service_role` keeps `SELECT`/`INSERT`/`UPDATE`/`DELETE` on everything,
-- matching Supabase's own documented contract for that key (it already
-- carries `BYPASSRLS`, so the grant — not RLS — is its only gate, and it is
-- the role this project's own `src/lib/supabase/admin.ts` and
-- `scripts/provision-account.ts` are trusted to hold per CLAUDE.md). It loses
-- the same unused `TRUNCATE`/`TRIGGER`/`REFERENCES` as the other two roles —
-- pure hardening, since nothing here ever used them and the secret key
-- needed to reach `service_role` at all is never exposed to a browser.
--
-- Idempotent and safe to run twice, on a fresh database or an existing one:
-- every `revoke` is a no-op if the privilege was never held, and every
-- `grant` is a no-op if already held. No RLS policy, `SECURITY DEFINER`
-- function, search_path pin, or application logic is touched — this file is
-- `GRANT`/`REVOKE` statements only.

begin;

-- ---------------------------------------------------------------------------
-- 1. Strip the implicit baseline. Whatever each role held before this line
--    (a correct Supabase bootstrap, a broken one, or something in between)
--    no longer matters — every grant this app relies on is re-created below,
--    from this file, instead of being inherited from outside it.
-- ---------------------------------------------------------------------------

revoke all privileges on all tables in schema public from anon, authenticated, service_role;
revoke all privileges on all sequences in schema public from anon, authenticated, service_role;
revoke all privileges on schema public from anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. service_role — SELECT/INSERT/UPDATE/DELETE everywhere (its RLS bypass
--    already makes the grant its only real gate), never TRUNCATE/TRIGGER/
--    REFERENCES.
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- 3. anon — SELECT only, and only on the tables a public ("to anon,
--    authenticated") select policy already names. No anon policy anywhere
--    in this codebase permits insert/update/delete, so none is granted here.
-- ---------------------------------------------------------------------------

grant select on public.categories                to anon;
grant select on public.products                   to anon;
grant select on public.product_images             to anon;
grant select on public.cutting_options            to anon;
grant select on public.product_cutting_options    to anon;
grant select on public.product_variants           to anon;
grant select on public.store_profile              to anon;
grant select on public.delivery_zones             to anon;
grant select on public.store_hours                to anon;
grant select on public.store_closures             to anon;
grant select on public.banners                    to anon;
grant select on public.collections                to anon;
grant select on public.collection_products         to anon;
grant select on public.combo_items                to anon;
grant select on public.v_variant_availability      to anon;

-- ---------------------------------------------------------------------------
-- 4. authenticated — SELECT only, on tables with no authenticated
--    insert/update/delete policy anywhere (every write to these happens
--    exclusively inside a SECURITY DEFINER function, which runs as its own
--    owner regardless of the caller's table grants — see CLAUDE.md's lock
--    ordering section for the functions themselves).
-- ---------------------------------------------------------------------------

grant select on public.product_stock                              to authenticated;
grant select on public.inventory_batches                           to authenticated;
grant select on public.stock_movements                             to authenticated;
grant select on public.checkout_reservations                       to authenticated;
grant select on public.checkout_reservation_items                  to authenticated;
grant select on public.checkout_reservation_combo_components       to authenticated;
grant select on public.audit_events                                to authenticated;
grant select on public.coupon_redemptions                          to authenticated;
grant select on public.cod_settlements                             to authenticated;
grant select on public.order_rider_assignments                     to authenticated;
grant select on public.rider_locations                             to authenticated;
grant select on public.delivery_attempts                           to authenticated;
grant select on public.v_rider_cash_balance                        to authenticated;
grant select on public.v_rider_location_points                     to authenticated;

-- public.profiles: select + update only (insert is handle_new_user's job,
-- security definer; no delete policy exists anywhere).
grant select, update on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 5. authenticated — SELECT, INSERT, UPDATE, DELETE, matching every table
--    that has a `for all` (or separate insert/update/delete) policy gated on
--    `public.is_admin()` or row ownership. RLS still decides which specific
--    rows and, for admin-gated tables, which role — this grant only lets the
--    statement reach that check instead of being refused before RLS even
--    runs.
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on public.customer_addresses      to authenticated;
grant select, insert, update, delete on public.categories              to authenticated;
grant select, insert, update, delete on public.products                to authenticated;
grant select, insert, update, delete on public.product_images          to authenticated;
grant select, insert, update, delete on public.cutting_options         to authenticated;
grant select, insert, update, delete on public.product_cutting_options to authenticated;
grant select, insert, update, delete on public.product_variants        to authenticated;
grant select, insert, update, delete on public.store_profile           to authenticated;
grant select, insert, update, delete on public.delivery_zones          to authenticated;
grant select, insert, update, delete on public.delivery_slot_templates to authenticated;
grant select, insert, update, delete on public.delivery_slots          to authenticated;
grant select, insert, update, delete on public.delivery_personnel      to authenticated;
grant select, insert, update, delete on public.rider_availability      to authenticated;
grant select, insert, update, delete on public.store_hours             to authenticated;
grant select, insert, update, delete on public.store_closures          to authenticated;
grant select, insert, update, delete on public.orders                  to authenticated;
grant select, insert, update, delete on public.order_items             to authenticated;
grant select, insert, update, delete on public.order_events            to authenticated;
grant select, insert, update, delete on public.payments                to authenticated;
grant select, insert, update, delete on public.refunds                 to authenticated;
grant select, insert, update, delete on public.business_settings       to authenticated;
grant select, insert, update, delete on public.coupons                 to authenticated;
grant select, insert, update, delete on public.push_subscriptions      to authenticated;
grant select, insert, update, delete on public.banners                 to authenticated;
grant select, insert, update, delete on public.collections             to authenticated;
grant select, insert, update, delete on public.collection_products     to authenticated;
grant select, insert, update, delete on public.combo_items             to authenticated;

-- public.order_delivery_pins: intentionally receives no grant of any kind,
-- for either role — 20261202000900_rls.sql enables RLS with no policy at all
-- for this table, by design ("no policy for anyone"), and explicitly revokes
-- all privileges from anon/authenticated for exactly this reason. Nothing
-- above re-grants it, and this comment exists so a future edit of this file
-- does not "fix" the omission by mistake.

-- public.v_admin_revenue_daily / v_admin_product_performance / v_admin_summary:
-- intentionally receive no grant either — 20261206000600_analytics.sql
-- revokes them from public/anon/authenticated and exposes their data only
-- through admin_revenue_daily()/admin_product_performance()/admin_summary(),
-- each of which re-checks public.is_admin() itself. Re-stating the revoke
-- here (harmless no-op, matches this file's own blanket revoke in step 1)
-- rather than silently relying on step 1 alone:
revoke all on public.v_admin_revenue_daily        from anon, authenticated;
revoke all on public.v_admin_product_performance  from anon, authenticated;
revoke all on public.v_admin_summary              from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Helper predicate functions evaluated inside RLS USING/WITH CHECK
--    clauses. Every one of them has relied, since it was first created, on
--    Postgres's default "EXECUTE granted to PUBLIC at CREATE FUNCTION time"
--    — nothing in this codebase has ever revoked or re-granted them
--    explicitly. That implicit default is exactly the kind of state this
--    migration was written because a hosted project's copy had drifted
--    from local's, so it is pinned explicitly here rather than left to
--    chance a second time. Nothing about their behaviour, SECURITY DEFINER
--    status or search_path changes — only an explicit grant is added.
-- ---------------------------------------------------------------------------

grant execute on function public.is_privileged_connection() to anon, authenticated, service_role;
grant execute on function public.current_app_role()         to anon, authenticated, service_role;
grant execute on function public.is_admin()                 to anon, authenticated, service_role;
grant execute on function public.is_delivery()               to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7. Default privileges for anything created after this migration by the
--    role migrations run as (`postgres`). Covers service_role only — its
--    baseline is uniform (SELECT/INSERT/UPDATE/DELETE everywhere, per step 2
--    above) so a future table should not need a repeat of this migration
--    just for service_role to reach it. anon/authenticated deliberately get
--    no default here: unlike service_role their correct privilege set is
--    different for every table (it depends on that table's own RLS
--    policies, as the rest of this file shows), so a future migration that
--    adds a table must keep adding its own explicit anon/authenticated
--    grants alongside its RLS policies, the same way every migration before
--    this one already does for every function grant.
-- ---------------------------------------------------------------------------

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;

alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;

commit;
