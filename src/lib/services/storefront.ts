import "server-only";

import { sanitizeSearchTerm } from "@/lib/search";
import { createClient } from "@/lib/supabase/server";

// Public-catalogue reads for the storefront. Deliberately separate from
// lib/services/catalogue.ts (the admin module): the storefront only ever
// needs is_available/is_active rows and the live availability view, while the
// admin module reads product_stock directly (admin-only under RLS).

export async function listStorefrontCategories() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, slug, name_en, name_ta, description, image_path, meta_title, meta_description")
    .eq("is_active", true)
    .order("sort_order")
    .order("name_en");

  if (error) throw new Error(`Could not load categories: ${error.message}`);
  return data;
}

// Single-category lookup for /shop/category/[slug]'s metadata and 404 handling.
export async function getStorefrontCategory(slug: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, slug, name_en, name_ta, description, image_path, meta_title, meta_description")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw new Error(`Could not load the category: ${error.message}`);
  return data;
}

// product_stock is admin-only under RLS (see the RLS migration) — v_variant_availability
// is the only public window onto it. It cannot be embedded via a PostgREST foreign-key
// join (it is a view, not a table with a declared FK), so every storefront read merges
// it in a second, cheap query keyed by variant_id.
async function availabilityByVariant(
  supabase: Awaited<ReturnType<typeof createClient>>,
  variantIds: string[],
) {
  if (variantIds.length === 0)
    return new Map<string, { availableG: number; isSellable: boolean; packsAvailable: number }>();

  const { data, error } = await supabase
    .from("v_variant_availability")
    .select("variant_id, available_g, packs_available, is_sellable")
    .in("variant_id", variantIds);

  if (error) throw new Error(`Could not load availability: ${error.message}`);

  return new Map(
    data.map((row) => [
      row.variant_id,
      { availableG: row.available_g, isSellable: row.is_sellable, packsAvailable: row.packs_available },
    ]),
  );
}

export async function listStorefrontProducts(options?: {
  categorySlug?: string;
  search?: string;
}) {
  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select(
      `id, slug, name_en, name_ta, description_en, gross_weight_g,
       net_weight_min_g, net_weight_max_g, sort_order, category_id,
       categories!inner ( id, slug, name_en, image_path ),
       product_variants ( id, label, pack_weight_g, price_paise, cleaning_charge_paise, is_active, sort_order ),
       product_images ( id, storage_path, alt_text, is_primary, sort_order ),
       product_cutting_options ( cutting_option_id )`,
    )
    .eq("is_active", true)
    .eq("is_available", true)
    .order("sort_order")
    .order("name_en");

  if (options?.categorySlug) {
    query = query.eq("categories.slug", options.categorySlug);
  }

  const term = options?.search ? sanitizeSearchTerm(options.search) : "";
  if (term.length > 0) {
    // English and Tamil name search in one round trip.
    query = query.or(`name_en.ilike.%${term}%,name_ta.ilike.%${term}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Could not load products: ${error.message}`);

  const variantIds = data.flatMap((p) => p.product_variants.map((v) => v.id));
  const availability = await availabilityByVariant(supabase, variantIds);

  return data.map((product) => ({
    ...product,
    product_variants: product.product_variants.map((variant) => ({
      ...variant,
      available_g: availability.get(variant.id)?.availableG ?? 0,
      packs_available: availability.get(variant.id)?.packsAvailable ?? 0,
      is_sellable: availability.get(variant.id)?.isSellable ?? false,
    })),
  }));
}

export async function getStorefrontProduct(slug: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name_en, name_ta, description_en, description_ta,
       meta_title, meta_description,
       gross_weight_g, net_weight_min_g, net_weight_max_g, category_id, is_combo,
       categories ( id, slug, name_en, image_path ),
       product_variants (
         id, label, pack_weight_g, price_paise, cleaning_charge_paise,
         estimated_net_weight_min_g, estimated_net_weight_max_g, is_active, sort_order
       ),
       product_cutting_options (
         cutting_option_id, extra_charge_paise, yield_pct, is_default,
         cutting_options ( id, code, name_en, name_ta, description )
       ),
       product_images ( id, storage_path, alt_text, is_primary, sort_order )`,
    )
    .eq("slug", slug)
    .eq("is_active", true)
    // Deliberately NOT filtered on is_available: a product temporarily taken
    // off today's catch must keep resolving as a real page showing "sold out"
    // (product_variants.is_sellable already drives that UI and the Offer
    // JSON-LD's OutOfStock availability), not 404 — a 404 on every day the
    // catch runs out would tank the page's ranking and SEO history for a
    // purely transient, same-day state. is_active=false (a real catalogue
    // removal) is the only condition that should 404 this route.
    .maybeSingle();

  if (error) throw new Error(`Could not load the product: ${error.message}`);
  if (!data) return null;

  const availability = await availabilityByVariant(
    supabase,
    data.product_variants.map((v) => v.id),
  );

  return {
    ...data,
    product_variants: data.product_variants.map((variant) => ({
      ...variant,
      available_g: availability.get(variant.id)?.availableG ?? 0,
      packs_available: availability.get(variant.id)?.packsAvailable ?? 0,
      is_sellable: availability.get(variant.id)?.isSellable ?? false,
    })),
  };
}

export async function listRelatedProducts(categoryId: string, excludeProductId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name_en, name_ta,
       categories ( image_path ),
       product_variants ( id, label, pack_weight_g, price_paise, cleaning_charge_paise, is_active ),
       product_images ( storage_path, alt_text, is_primary )`,
    )
    .eq("category_id", categoryId)
    .eq("is_active", true)
    .eq("is_available", true)
    .neq("id", excludeProductId)
    .order("sort_order")
    .limit(4);

  if (error) throw new Error(`Could not load related products: ${error.message}`);

  const variantIds = data.flatMap((p) => p.product_variants.map((v) => v.id));
  const availability = await availabilityByVariant(supabase, variantIds);

  return data.map((product) => ({
    ...product,
    product_variants: product.product_variants.map((variant) => ({
      ...variant,
      available_g: availability.get(variant.id)?.availableG ?? 0,
      packs_available: availability.get(variant.id)?.packsAvailable ?? 0,
      is_sellable: availability.get(variant.id)?.isSellable ?? false,
    })),
  }));
}

// Real co-purchase data (get_frequently_bought_with), not a fabricated or
// AI-generated recommendation — see that function's header in
// 20261206000500_cross_sell.sql.
export async function listFrequentlyBoughtWith(productId: string, limit = 4) {
  const supabase = await createClient();

  const { data: pairs, error: pairsError } = await supabase.rpc("get_frequently_bought_with", {
    p_product_id: productId,
    p_limit: limit,
  });

  if (pairsError) {
    throw new Error(`Could not load frequently bought together: ${pairsError.message}`);
  }
  if (pairs.length === 0) return [];

  const productIds = pairs.map((p) => p.product_id);

  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name_en, name_ta,
       categories ( image_path ),
       product_variants ( id, label, pack_weight_g, price_paise, cleaning_charge_paise, is_active ),
       product_images ( storage_path, alt_text, is_primary ),
       product_cutting_options ( cutting_option_id )`,
    )
    .in("id", productIds)
    .eq("is_active", true)
    .eq("is_available", true);

  if (error) throw new Error(`Could not load related products: ${error.message}`);

  const variantIds = data.flatMap((p) => p.product_variants.map((v) => v.id));
  const availability = await availabilityByVariant(supabase, variantIds);

  // Preserve the co-purchase-count ordering the RPC already computed.
  const byId = new Map(data.map((p) => [p.id, p]));

  return productIds
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => p !== undefined)
    .map((product) => ({
      ...product,
      product_variants: product.product_variants.map((variant) => ({
        ...variant,
        available_g: availability.get(variant.id)?.availableG ?? 0,
        packs_available: availability.get(variant.id)?.packsAvailable ?? 0,
        is_sellable: availability.get(variant.id)?.isSellable ?? false,
      })),
    }));
}

export async function resolveZoneForPoint(lat: number, lng: number) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("resolve_delivery_zone", {
    p_lat: lat,
    p_lng: lng,
  });

  if (error) throw new Error(`Could not check delivery availability: ${error.message}`);
  return data ?? null;
}

export async function listAvailableSlotsForZone(zoneId: string, days = 7) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("available_delivery_slots", {
    p_zone_id: zoneId,
    p_days: days,
  });

  if (error) throw new Error(`Could not load delivery slots: ${error.message}`);
  return data;
}

export async function listMyAddresses() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("customer_addresses")
    .select(
      `id, label, recipient_name, recipient_phone, line1, line2, landmark,
       city, pincode, zone_id, is_default,
       delivery_zones ( id, name, delivery_fee_paise, min_order_paise )`,
    )
    .eq("is_active", true)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Could not load your addresses: ${error.message}`);
  return data;
}

export type StorefrontCategory = Awaited<ReturnType<typeof listStorefrontCategories>>[number];
export type StorefrontCategoryDetail = NonNullable<
  Awaited<ReturnType<typeof getStorefrontCategory>>
>;
export type StorefrontProduct = Awaited<ReturnType<typeof listStorefrontProducts>>[number];
export type StorefrontProductDetail = NonNullable<
  Awaited<ReturnType<typeof getStorefrontProduct>>
>;
export type RelatedProduct = Awaited<ReturnType<typeof listRelatedProducts>>[number];
export type MyAddress = Awaited<ReturnType<typeof listMyAddresses>>[number];
