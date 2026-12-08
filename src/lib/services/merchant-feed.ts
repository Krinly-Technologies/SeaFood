import "server-only";

import { publicImageUrl, resolveStorefrontImage } from "@/lib/format";
import { canonicalUrl, metaDescription } from "@/lib/seo";
import { listStorefrontProducts, type StorefrontProduct } from "@/lib/services/storefront";

// One entry per already-published product, built only from real catalogue
// data (price, stock, image, category) — no fabricated GTIN/MPN/brand. Google
// Merchant Center accepts items with no GTIN/MPN/brand as long as
// identifier_exists is "no"; see SEO_SETUP.md for the Merchant Center-side
// setup this feed route still needs once a real account exists.
export type MerchantFeedItem = {
  id: string;
  title: string;
  description: string;
  link: string;
  imageLink: string | null;
  availability: "in_stock" | "out_of_stock";
  priceRupees: number;
  productCategory: string;
};

function productImageUrl(product: StorefrontProduct): string | null {
  const primary = product.product_images.find((img) => img.is_primary) ?? product.product_images[0];
  if (primary) return publicImageUrl(primary.storage_path);
  const categoryImagePath = product.categories?.image_path;
  if (!categoryImagePath) return null;
  // resolveStorefrontImage() returns root-relative paths as-is for <Image src>
  // use, but Google Merchant Center's g:image_link requires a fully-qualified
  // URL — a relative path is rejected by Google's feed validator.
  const resolved = resolveStorefrontImage(categoryImagePath);
  return resolved.startsWith("/") ? canonicalUrl(resolved) : resolved;
}

export async function listMerchantFeedItems(): Promise<MerchantFeedItem[]> {
  const products = await listStorefrontProducts();

  return products
    .map((product) => {
      const activeVariants = product.product_variants.filter((v) => v.is_active);
      const cheapest = activeVariants.reduce<(typeof activeVariants)[number] | null>(
        (min, v) => (min === null || v.price_paise < min.price_paise ? v : min),
        null,
      );
      if (!cheapest) return null;

      return {
        id: product.id,
        title: product.name_en,
        description: metaDescription(product.description_en, product.name_en, 5000),
        link: canonicalUrl(`/shop/${product.slug}`),
        imageLink: productImageUrl(product),
        availability: activeVariants.some((v) => v.is_sellable) ? "in_stock" : "out_of_stock",
        priceRupees: cheapest.price_paise / 100,
        productCategory: product.categories?.name_en ?? "",
      } satisfies MerchantFeedItem;
    })
    .filter((item): item is MerchantFeedItem => item !== null);
}
