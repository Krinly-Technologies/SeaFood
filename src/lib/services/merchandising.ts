import "server-only";

import { createClient } from "@/lib/supabase/server";

// Public reads for storefront merchandising (banners, curated collections).
// Deliberately separate from lib/services/merchandising-admin.ts, the same way
// storefront.ts is split from catalogue.ts: this module only ever needs
// is_active rows within their display window, never the admin-only full set.

export async function listActiveBanners() {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("banners")
    .select(
      "id, title, subtitle, cta_label, cta_href, image_path_desktop, image_path_mobile, sort_order",
    )
    .eq("is_active", true)
    .or(`start_at.is.null,start_at.lte.${nowIso}`)
    .or(`end_at.is.null,end_at.gt.${nowIso}`)
    .order("sort_order");

  if (error) throw new Error(`Could not load banners: ${error.message}`);
  return data;
}

// product_stock is admin-only under RLS — v_variant_availability is the public
// window onto it, and it cannot be embedded via a PostgREST foreign-key join
// (it's a view). Duplicated from storefront.ts's private helper rather than
// imported across modules, matching the existing catalogue.ts/storefront.ts split.
async function availabilityByVariant(
  supabase: Awaited<ReturnType<typeof createClient>>,
  variantIds: string[],
) {
  if (variantIds.length === 0) return new Map<string, { availableG: number; isSellable: boolean }>();

  const { data, error } = await supabase
    .from("v_variant_availability")
    .select("variant_id, available_g, is_sellable")
    .in("variant_id", variantIds);

  if (error) throw new Error(`Could not load availability: ${error.message}`);

  return new Map(
    data.map((row) => [
      row.variant_id,
      { availableG: row.available_g, isSellable: row.is_sellable },
    ]),
  );
}

export async function listCollectionWithProducts(slug: string, limit?: number) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("collections")
    .select(
      `id, slug, title_en, title_ta, subtitle,
       collection_products (
         sort_order,
         products!inner (
           id, slug, name_en, name_ta, sort_order, is_active, is_available,
           net_weight_min_g, net_weight_max_g,
           categories ( image_path ),
           product_variants ( id, label, pack_weight_g, price_paise, cleaning_charge_paise, is_active ),
           product_images ( storage_path, alt_text, is_primary ),
           product_cutting_options ( cutting_option_id )
         )
       )`,
    )
    .eq("slug", slug)
    .eq("is_active", true)
    .order("sort_order", { referencedTable: "collection_products" })
    .maybeSingle();

  if (error) throw new Error(`Could not load the collection: ${error.message}`);
  if (!data) return null;

  // The products!inner join only guarantees a matching row exists, not that it
  // is currently sellable — filtered here rather than via a dotted-path filter
  // on the embedded resource, which PostgREST does not reliably support for
  // a doubly-nested embed like this one.
  const live = data.collection_products.filter(
    (m) => m.products.is_active && m.products.is_available,
  );
  const members = limit ? live.slice(0, limit) : live;
  const products = members.map((m) => m.products);
  const variantIds = products.flatMap((p) => p.product_variants.map((v) => v.id));
  const availability = await availabilityByVariant(supabase, variantIds);

  return {
    id: data.id,
    slug: data.slug,
    title_en: data.title_en,
    title_ta: data.title_ta,
    subtitle: data.subtitle,
    products: products.map((product) => ({
      ...product,
      product_variants: product.product_variants.map((variant) => ({
        ...variant,
        available_g: availability.get(variant.id)?.availableG ?? 0,
        is_sellable: availability.get(variant.id)?.isSellable ?? false,
      })),
    })),
  };
}

export async function listActiveCollections() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("collections")
    .select("id, slug, title_en, title_ta, subtitle")
    .eq("is_active", true)
    .order("sort_order");

  if (error) throw new Error(`Could not load collections: ${error.message}`);
  return data;
}

export type ActiveBanner = Awaited<ReturnType<typeof listActiveBanners>>[number];
export type CollectionWithProducts = NonNullable<
  Awaited<ReturnType<typeof listCollectionWithProducts>>
>;
