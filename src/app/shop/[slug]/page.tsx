import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import Footer from "@/components/Footer";
import ViewItemTracker from "@/components/analytics/ViewItemTracker";
import ShopNav from "@/components/storefront/ShopNav";
import AddToCartSheet from "@/components/storefront/AddToCartSheet";
import Breadcrumbs from "@/components/storefront/Breadcrumbs";
import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ProductCard from "@/components/storefront/ProductCard";
import TrustBadges from "@/components/storefront/TrustBadges";
import WhatsAppButton from "@/components/storefront/WhatsAppButton";
import { formatGrams, publicImageUrl, resolveStorefrontImage } from "@/lib/format";
import { breadcrumbJsonLd, canonicalUrl, metaDescription, productJsonLd } from "@/lib/seo";
import {
  getStorefrontProduct,
  listFrequentlyBoughtWith,
  listRelatedProducts,
} from "@/lib/services/storefront";
import { SITE } from "@/lib/site";

export async function generateMetadata({
  params,
}: PageProps<"/shop/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getStorefrontProduct(slug);
  if (!product) return notFound();

  const title = product.meta_title ?? product.name_en;
  const description = metaDescription(
    product.meta_description ?? product.description_en,
    `${product.name_en} — fresh, cleaned and cut to order. Order online for delivery in Chennai.`,
  );
  const url = canonicalUrl(`/shop/${product.slug}`);
  const primaryImage =
    product.product_images.find((img) => img.is_primary) ?? product.product_images[0];
  const image = primaryImage
    ? publicImageUrl(primaryImage.storage_path)
    : product.categories?.image_path
      ? resolveStorefrontImage(product.categories.image_path)
      : undefined;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, ...(image ? { images: [image] } : {}) },
    twitter: { card: "summary_large_image", title, description, ...(image ? { images: [image] } : {}) },
  };
}

export default async function ProductPage({ params }: PageProps<"/shop/[slug]">) {
  const { slug } = await params;
  const product = await getStorefrontProduct(slug);
  if (!product) notFound();

  const [related, frequentlyBoughtWith] = await Promise.all([
    listRelatedProducts(product.category_id, product.id),
    listFrequentlyBoughtWith(product.id),
  ]);

  const primaryImage =
    product.product_images.find((img) => img.is_primary) ?? product.product_images[0];
  // No per-product photo yet falls back to the category's own photo — see
  // ProductCard's identical fallback, which this mirrors for the hero image.
  const categoryImagePath = product.categories?.image_path;
  const activeVariants = product.product_variants.filter((v) => v.is_active);
  const cuttingOptions = product.product_cutting_options.map((pco) => ({
    cutting_option_id: pco.cutting_option_id,
    extra_charge_paise: pco.extra_charge_paise,
    is_default: pco.is_default,
    name_en: pco.cutting_options?.name_en ?? "Cut",
    code: pco.cutting_options?.code ?? null,
  }));

  const cheapestVariant = activeVariants.reduce<typeof activeVariants[number] | null>(
    (min, v) => (min === null || v.price_paise < min.price_paise ? v : min),
    null,
  );

  const categorySlug = product.categories?.slug;
  const categoryName = product.categories?.name_en;
  const breadcrumbItems = [
    { name: "Home", url: canonicalUrl("/") },
    { name: "Shop", url: canonicalUrl("/shop") },
    ...(categorySlug && categoryName
      ? [{ name: categoryName, url: canonicalUrl(`/shop/category/${categorySlug}`) }]
      : []),
    { name: product.name_en, url: canonicalUrl(`/shop/${product.slug}`) },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd(product, categoryName)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(breadcrumbItems)) }}
      />
      <ViewItemTracker
        productId={product.id}
        nameEn={product.name_en}
        categoryName={categoryName}
        priceRupees={cheapestVariant ? cheapestVariant.price_paise / 100 : 0}
      />
      <ShopNav />
      <main className="min-h-[70vh] bg-ivory pb-36 lg:pb-0">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              { name: "Shop", href: "/shop" },
              ...(categorySlug && categoryName
                ? [{ name: categoryName, href: `/shop/category/${categorySlug}` }]
                : []),
              { name: product.name_en, href: `/shop/${product.slug}` },
            ]}
          />

          <div className="mt-4 grid gap-8 md:grid-cols-2">
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-ink/5">
              {primaryImage ? (
                <Image
                  src={publicImageUrl(primaryImage.storage_path)}
                  alt={primaryImage.alt_text ?? product.name_en}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover"
                  priority
                />
              ) : categoryImagePath ? (
                <Image
                  src={resolveStorefrontImage(categoryImagePath)}
                  alt={product.name_en}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover"
                  priority
                />
              ) : (
                <div className="flex h-full items-center justify-center text-ink/30">
                  {product.name_en}
                </div>
              )}
            </div>

            <div>
              <h1 className="font-display text-3xl text-ink">{product.name_en}</h1>
              {product.name_ta && <p className="mt-1 text-base text-ink/50">{product.name_ta}</p>}
              {product.description_en && (
                <p className="mt-3 text-sm leading-relaxed text-ink/70">{product.description_en}</p>
              )}
              {product.description_ta && (
                <p className="mt-2 text-sm leading-relaxed text-ink/60" lang="ta">
                  {product.description_ta}
                </p>
              )}

              {product.net_weight_min_g && product.net_weight_max_g && (
                <p className="mt-2 text-xs text-ink/50">
                  Estimated net (edible) yield: {formatGrams(product.net_weight_min_g)}–
                  {formatGrams(product.net_weight_max_g)} per kg, cleaned — gross weight is what you
                  pay for; cleaning removes scales, gills and innards.
                </p>
              )}

              <div className="mt-6 border-t border-ink/10 pt-6">
                <AddToCartSheet
                  productId={product.id}
                  slug={product.slug}
                  nameEn={product.name_en}
                  nameTa={product.name_ta}
                  variants={activeVariants}
                  cuttingOptions={cuttingOptions}
                  imagePath={primaryImage?.storage_path ?? null}
                  isCombo={product.is_combo}
                />
              </div>

              <div className="mt-6 hidden lg:block">
                <TrustBadges />
              </div>
            </div>
          </div>

          {frequentlyBoughtWith.length > 0 && (
            <div className="mt-14">
              <h2 className="font-display text-xl text-ink">Frequently bought together</h2>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {frequentlyBoughtWith.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}
              </div>
            </div>
          )}

          {related.length > 0 && (
            <div className="mt-14">
              <h2 className="font-display text-xl text-ink">You may also like</h2>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {related.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
      <WhatsAppButton phone={SITE.phoneHref.replace("tel:", "")} />
    </>
  );
}
