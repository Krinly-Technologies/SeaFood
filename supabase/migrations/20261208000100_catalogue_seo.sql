-- Optional admin-editable SEO overrides for the storefront.
--
-- Nullable, no CHECK constraints: length is validated in the Zod schema at
-- the app layer (src/lib/validation/catalogue.ts), not here, so a save never
-- fails on a schema mismatch mid-launch. Falls back to name_en/description_en
-- at render time when unset (see src/lib/seo.ts) — these columns are overrides,
-- not the primary source of a page's title/description.

alter table public.products
  add column meta_title text,
  add column meta_description text;

alter table public.categories
  add column meta_title text,
  add column meta_description text;
