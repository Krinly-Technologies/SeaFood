import type { MetadataRoute } from "next";

import { createClient } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";

// Dynamic, database-driven: every published category and product appears
// automatically — no manual edit needed when the catalogue changes. Lists
// every is_active row, matching exactly which URLs actually resolve (see
// getStorefrontProduct's comment on why is_available is deliberately not a
// filter here, or in that query) — a product only drops out of the sitemap
// when it's a real catalogue removal, not a same-day sellout.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient();

  const [{ data: categories }, { data: products }] = await Promise.all([
    supabase.from("categories").select("slug, updated_at").eq("is_active", true),
    // Not filtered on is_available: a temporarily out-of-stock product still
    // resolves (see getStorefrontProduct's identical comment) and should stay
    // in the sitemap — removing it on every day the catch sells out would
    // read to a crawler as the URL disappearing and reappearing constantly.
    supabase.from("products").select("slug, updated_at").eq("is_active", true),
  ]);

  const categoryEntries: MetadataRoute.Sitemap = (categories ?? []).map((category) => ({
    url: `${SITE.url}/shop/category/${category.slug}`,
    lastModified: new Date(category.updated_at),
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const productEntries: MetadataRoute.Sitemap = (products ?? []).map((product) => ({
    url: `${SITE.url}/shop/${product.slug}`,
    lastModified: new Date(product.updated_at),
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [
    {
      url: SITE.url,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE.url}/shop`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE.url}/delivery-areas`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...categoryEntries,
    ...productEntries,
  ];
}
