import type { Metadata } from "next";

import ShopListing from "@/components/storefront/ShopListing";
import { canonicalUrl } from "@/lib/seo";

export async function generateMetadata({
  searchParams,
}: PageProps<"/shop">): Promise<Metadata> {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : undefined;
  const categorySlug = typeof params.category === "string" ? params.category : undefined;

  if (search) {
    // Filtered search results are thin, duplicate content per query — keep
    // them out of the index while still letting them render normally.
    return { title: "Search results", robots: { index: false, follow: true } };
  }

  if (categorySlug) {
    // The old query-string category filter still works (nothing links to it
    // internally anymore — see ShopListing's pills — but it isn't redirected
    // in case it's bookmarked). Canonicalize it onto the real category URL
    // rather than the generic /shop, since that's the same content under
    // its actual crawlable address.
    return { alternates: { canonical: canonicalUrl(`/shop/category/${categorySlug}`) } };
  }

  return {
    title: "Today's Catch",
    description:
      "Browse today's fresh fish, prawns, crab and more — cleaned and cut to order, delivered to your Chennai door on a slot you choose.",
    alternates: { canonical: canonicalUrl("/shop") },
  };
}

export default async function ShopPage({
  searchParams,
}: PageProps<"/shop">) {
  const params = await searchParams;
  const categorySlug = typeof params.category === "string" ? params.category : undefined;
  const search = typeof params.q === "string" ? params.q : undefined;
  // The mobile bottom nav's "Search" tab links here with `?focus=search`, so
  // tapping it pops the keyboard immediately instead of just scrolling down
  // to an empty-looking field.
  const focusSearch = params.focus === "search";

  return <ShopListing categorySlug={categorySlug} search={search} focusSearch={focusSearch} />;
}
