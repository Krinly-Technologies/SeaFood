import "server-only";

import { createClient } from "@/lib/supabase/server";

// Reads for the catalogue module. Each function is one round trip — embedded
// selects rather than a query per row, which matters on the free tier.

export async function listCategories() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select(
      "id, slug, name_en, name_ta, description, image_path, meta_title, meta_description, sort_order, is_active",
    )
    .order("sort_order")
    .order("name_en");

  if (error) throw new Error(`Could not load categories: ${error.message}`);
  return data;
}

export async function listProducts() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name_en, name_ta, is_active, is_available, is_combo, sort_order,
       gross_weight_g, net_weight_min_g, net_weight_max_g, low_stock_threshold_g,
       category_id,
       categories ( id, name_en ),
       product_variants ( id, label, pack_weight_g, price_paise, is_active ),
       product_stock ( available_g, reserved_g, sold_g )`,
    )
    .order("sort_order")
    .order("name_en");

  if (error) throw new Error(`Could not load products: ${error.message}`);
  return data;
}

// Component picker for the combo form — real, stocked products only. A combo
// cannot contain another combo (combo_items has no is_combo concept at all,
// by design — see 20261206000200_combos.sql).
export async function listComboEligibleProducts(excludeProductId?: string) {
  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select("id, name_en")
    .eq("is_combo", false)
    .eq("is_active", true)
    .order("name_en");

  if (excludeProductId) query = query.neq("id", excludeProductId);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load products: ${error.message}`);
  return data;
}

// Display-name lookup for a combo's existing components, by id — separate
// from listComboEligibleProducts because a component already in a combo may
// since have been deactivated, and should still show its real name, not
// "Unknown product". (A nested products(...) nested-select embed here
// defeats supabase-js's select-string type inference for a table that has
// two foreign keys to the same target, hence a plain follow-up query.)
export async function getProductNamesByIds(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();

  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select("id, name_en").in("id", ids);

  if (error) throw new Error(`Could not load product names: ${error.message}`);
  return new Map(data.map((p) => [p.id, p.name_en]));
}

export async function getProductDetail(productId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(
      `id, slug, name_en, name_ta, description_en, description_ta,
       meta_title, meta_description,
       gross_weight_g, net_weight_min_g, net_weight_max_g,
       low_stock_threshold_g, sort_order, is_active, is_available, is_combo, category_id,
       categories ( id, name_en ),
       product_variants (
         id, label, pack_weight_g, price_paise, cleaning_charge_paise,
         estimated_net_weight_min_g, estimated_net_weight_max_g, is_active, sort_order
       ),
       product_cutting_options (
         cutting_option_id, extra_charge_paise, yield_pct, is_default,
         cutting_options ( id, code, name_en, name_ta )
       ),
       product_images ( id, storage_path, alt_text, is_primary, sort_order ),
       product_stock ( available_g, reserved_g, sold_g, wasted_g ),
       combo_items!combo_items_combo_product_id_fkey (
         id, component_product_id, component_pack_weight_g, display_label, sort_order
       )`,
    )
    .eq("id", productId)
    .maybeSingle();

  if (error) throw new Error(`Could not load the product: ${error.message}`);
  return data;
}

export async function listCuttingOptions() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("cutting_options")
    .select("id, code, name_en, name_ta, description, sort_order, is_active")
    .order("sort_order")
    .order("name_en");

  if (error) throw new Error(`Could not load cutting options: ${error.message}`);
  return data;
}

export type CategoryRow = Awaited<ReturnType<typeof listCategories>>[number];
export type ProductRow = Awaited<ReturnType<typeof listProducts>>[number];
export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProductDetail>>>;
export type CuttingOptionRow = Awaited<ReturnType<typeof listCuttingOptions>>[number];
