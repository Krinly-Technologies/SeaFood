-- Annai Fish World · Create the missing product-images storage bucket
--
-- 20261202000900_rls.sql has always defined storage.objects policies for
-- bucket_id = 'product-images' ("public-read so the storefront can use plain
-- CDN URLs"), but no migration ever created the bucket row itself — unlike
-- storefront-images, which 20261206000100_merchandising.sql does create.
-- Local dev apparently had this bucket from a one-off manual dashboard
-- action during early development that was never captured here, the same
-- category of local/hosted divergence already diagnosed for the explicit
-- grants in 20261207000100 and PostGIS's search_path in 20261204000100.
-- Confirmed missing on the hosted project when a product-image upload
-- failed with "Bucket not found" despite the RLS policies existing.

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;
