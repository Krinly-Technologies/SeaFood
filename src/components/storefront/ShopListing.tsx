import Link from "next/link";
import { ChevronDown, Clock3, MapPin, Search } from "lucide-react";

import Footer from "@/components/Footer";
import ShopNav from "@/components/storefront/ShopNav";
import BannerCarousel from "@/components/storefront/BannerCarousel";
import CategoryGrid from "@/components/storefront/CategoryGrid";
import CollectionRail from "@/components/storefront/CollectionRail";
import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ProductCard from "@/components/storefront/ProductCard";
import TrustBadges from "@/components/storefront/TrustBadges";
import WhatsAppButton from "@/components/storefront/WhatsAppButton";
import { EmptyState } from "@/components/ui/surfaces";
import { listActiveBanners, listCollectionWithProducts } from "@/lib/services/merchandising";
import { listStorefrontCategories, listStorefrontProducts } from "@/lib/services/storefront";
import { SITE } from "@/lib/site";

// Shared between /shop (all products / search results) and
// /shop/category/[slug] (a dedicated, crawlable category landing page) — the
// grid, pills, banners and collections are identical; only which products
// load and which heading/breadcrumb wraps them differs, which the two thin
// page components handle themselves.
export default async function ShopListing({
  categorySlug,
  search,
  focusSearch = false,
  heading = "Today's Catch",
  subheading = "Fresh off the boat, cleaned and cut to order.",
  breadcrumb,
}: {
  categorySlug?: string;
  search?: string;
  focusSearch?: boolean;
  heading?: string;
  subheading?: string;
  breadcrumb?: React.ReactNode;
}) {
  const isBrowsing = !categorySlug && !search;

  const [categories, products, banners, freshCatch, bestsellers] = await Promise.all([
    listStorefrontCategories(),
    listStorefrontProducts({ categorySlug, search }),
    isBrowsing ? listActiveBanners() : Promise.resolve([]),
    isBrowsing ? listCollectionWithProducts("today-fresh-catch", 8) : Promise.resolve(null),
    isBrowsing ? listCollectionWithProducts("bestsellers", 8) : Promise.resolve(null),
  ]);

  return (
    <>
      <ShopNav theme="storefront" />

      {/* Delivery info bar — the store's own stated service area (see
          SITE.address/deliveryRadiusKm in src/lib/site.ts); there's no
          per-customer location picker to preserve here, so this links to the
          real serviceability checker (/delivery-areas) instead of inventing
          one. */}
      <div className="border-b border-ink/10 bg-ink/[0.03]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6 sm:text-sm">
          <Link href="/delivery-areas" className="flex min-w-0 items-center gap-1.5 text-ink/80">
            <MapPin className="size-4 shrink-0 text-blue-600" />
            <span className="truncate">
              Deliver to <span className="font-semibold text-ink">{SITE.address.city}, {SITE.address.pincode}</span>
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-ink/40" />
          </Link>
          <span className="flex shrink-0 items-center gap-1.5 font-medium text-blue-700">
            <Clock3 className="size-3.5" />
            Slot-based delivery
          </span>
        </div>
      </div>

      <main className="min-h-[70vh] bg-ivory-dim/40 pb-24 lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
          {breadcrumb}

          {isBrowsing && (
            <h1 className="sr-only">{heading}</h1>
          )}

          <form
            action="/shop"
            id="search"
            className="relative mb-5 flex items-center"
          >
            {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
            <Search className="pointer-events-none absolute left-4 size-4 text-ink/40" />
            <input
              name="q"
              defaultValue={search}
              placeholder="Search fish, prawns, crab & more…"
              autoFocus={focusSearch}
              className="h-12 w-full rounded-full border border-ink/10 bg-white pl-11 pr-4 text-sm text-ink shadow-sm placeholder:text-ink/40 focus:border-blue-400 focus:outline-none"
            />
          </form>

          {isBrowsing && banners.length > 0 && (
            <div className="mb-6">
              <BannerCarousel banners={banners} />
            </div>
          )}

          {!isBrowsing && (
            <div className="mb-6">
              <h2 className="font-display text-2xl text-ink">{heading}</h2>
              <p className="mt-1 text-sm text-ink/60">{subheading}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/shop"
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    !categorySlug
                      ? "bg-blue-600 text-white"
                      : "border border-ink/15 bg-white text-ink/70 hover:border-ink/30"
                  }`}
                >
                  All
                </Link>
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    href={`/shop/category/${category.slug}`}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                      categorySlug === category.slug
                        ? "bg-blue-600 text-white"
                        : "border border-ink/15 bg-white text-ink/70 hover:border-ink/30"
                    }`}
                  >
                    {category.name_en}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {isBrowsing && (
            <div className="mb-8">
              <TrustBadges theme="storefront" />
            </div>
          )}

          {isBrowsing && (
            <div className="mb-8">
              <h2 className="mb-3 font-display text-xl text-ink sm:text-2xl">Shop by Category</h2>
              <CategoryGrid categories={categories} />
            </div>
          )}

          <div>
            {isBrowsing && freshCatch && freshCatch.products.length > 0 && (
              <div className="mb-8">
                <CollectionRail
                  title={freshCatch.title_en}
                  subtitle={freshCatch.subtitle}
                  products={freshCatch.products}
                  theme="storefront"
                />
              </div>
            )}

            {isBrowsing && bestsellers && bestsellers.products.length > 0 && (
              <div className="mb-8">
                <CollectionRail
                  title={bestsellers.title_en}
                  subtitle={bestsellers.subtitle}
                  products={bestsellers.products}
                  theme="storefront"
                />
              </div>
            )}

            {isBrowsing && (
              <h2 className="mb-4 font-display text-xl text-ink sm:text-2xl">
                All of today&apos;s catch
              </h2>
            )}
            {products.length === 0 ? (
              <div className="rounded-2xl border border-ink/10 bg-white">
                <EmptyState
                  title="Nothing matches right now"
                  description="Try another search term, or check back — the catch changes daily."
                  illustration="/assets/illustrations/no-results.webp"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {products.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    theme="storefront"
                    priority={index < 4}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <div className="hidden lg:block">
        <Footer />
      </div>
      <MobileBottomNav theme="storefront" />
      <WhatsAppButton phone={SITE.phoneHref.replace("tel:", "")} />
    </>
  );
}
