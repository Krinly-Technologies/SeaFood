-- Annai Fish World · Fix: /shop (and every product page) throwing
-- "permission denied for relation v_variant_availability" for signed-in
-- customers, while working fine signed out.
--
-- 20261202000900_rls.sql originally granted SELECT on the public
-- availability view to both `anon` and `authenticated`. The later audit
-- migration 20261207000100_explicit_database_privileges.sql revoked every
-- privilege on every public table/view and re-granted each one explicitly
-- from a hand-written list — but that list only re-added `anon` for
-- v_variant_availability (line 97), dropping `authenticated`. Every
-- storefront read (listStorefrontProducts, getStorefrontProduct,
-- listRelatedProducts, listFrequentlyBoughtWith — all via
-- src/lib/services/storefront.ts's availabilityByVariant) queries this view,
-- so any logged-in customer's page load failed at that query while an
-- anonymous visitor's did not.

grant select on public.v_variant_availability to authenticated;
