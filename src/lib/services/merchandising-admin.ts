import "server-only";

import { createClient } from "@/lib/supabase/server";

// Admin reads for the Storefront Management screens. Unlike merchandising.ts,
// these see every row regardless of is_active or display window — an admin
// must be able to find and edit something before publishing it.

export async function listBanners() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("banners")
    .select(
      `id, title, subtitle, cta_label, cta_href, image_path_desktop, image_path_mobile,
       sort_order, is_active, start_at, end_at`,
    )
    .order("sort_order")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Could not load banners: ${error.message}`);
  return data;
}

export async function listCollections() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("collections")
    .select(
      `id, slug, title_en, title_ta, subtitle, sort_order, is_active,
       collection_products (
         sort_order,
         products ( id, name_en )
       )`,
    )
    .order("sort_order")
    .order("title_en");

  if (error) throw new Error(`Could not load collections: ${error.message}`);
  return data;
}

export type AdminBanner = Awaited<ReturnType<typeof listBanners>>[number];
export type AdminCollection = Awaited<ReturnType<typeof listCollections>>[number];
