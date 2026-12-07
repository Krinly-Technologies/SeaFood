import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";

import Footer from "@/components/Footer";
import ShopNav from "@/components/storefront/ShopNav";
import BannerCarousel from "@/components/storefront/BannerCarousel";
import CollectionRail from "@/components/storefront/CollectionRail";
import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ProductCard from "@/components/storefront/ProductCard";
import TrustBadges from "@/components/storefront/TrustBadges";
import WhatsAppButton from "@/components/storefront/WhatsAppButton";
import { EmptyState } from "@/components/ui/surfaces";
import { resolveStorefrontImage } from "@/lib/format";
import { listActiveBanners, listCollectionWithProducts } from "@/lib/services/merchandising";
import { listStorefrontCategories, listStorefrontProducts } from "@/lib/services/storefront";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Today's Catch" };

export default async function ShopPage({
  searchParams,
}: PageProps<"/shop">) {
  const params = await searchParams;
  const categorySlug = typeof params.category === "string" ? params.category : undefined;
  const search = typeof params.q === "string" ? params.q : undefined;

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
      <ShopNav />
      <main className="min-h-[70vh] bg-ivory pb-20 lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          {isBrowsing && banners.length > 0 && (
            <div className="mb-6">
              <BannerCarousel banners={banners} />
            </div>
          )}

          <div
            id="search"
            className="relative flex flex-col gap-4 overflow-hidden rounded-2xl bg-[url('/assets/textures/ocean-wave.webp')] bg-cover bg-center px-4 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-6"
          >
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-ivory/70" />
            <div className="relative">
              <h1 className="font-display text-3xl text-ink">Today&apos;s Catch</h1>
              <p className="mt-1 text-sm text-ink/60">
                Fresh off the boat, cleaned and cut to order.
              </p>
            </div>
            <form action="/shop" className="relative flex w-full max-w-sm items-center gap-2 sm:w-auto">
              {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
                <input
                  name="q"
                  defaultValue={search}
                  placeholder="Search fish, prawns, crab… / மீன் தேடு"
                  className="h-10 w-full rounded-full border border-ink/15 bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink/40 focus:border-ink/40 focus:outline-none"
                />
              </div>
            </form>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              href="/shop"
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                !categorySlug ? "bg-ink text-ivory" : "bg-ink/5 text-ink/70 hover:bg-ink/10"
              }`}
            >
              All
            </Link>
            {categories.map((category) => (
              <Link
                key={category.id}
                href={`/shop?category=${category.slug}`}
                className={`flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-5 text-sm font-medium transition ${
                  categorySlug === category.slug
                    ? "bg-ink text-ivory"
                    : "bg-ink/5 text-ink/70 hover:bg-ink/10"
                }`}
              >
                {category.image_path && (
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-ink/10">
                    <Image
                      src={resolveStorefrontImage(category.image_path)}
                      alt=""
                      fill
                      sizes="44px"
                      className="object-cover"
                    />
                  </span>
                )}
                {category.name_en}
              </Link>
            ))}
          </div>

          {isBrowsing && freshCatch && freshCatch.products.length > 0 && (
            <div className="mt-8">
              <CollectionRail
                title={freshCatch.title_en}
                subtitle={freshCatch.subtitle}
                products={freshCatch.products}
              />
            </div>
          )}

          {isBrowsing && bestsellers && bestsellers.products.length > 0 && (
            <div className="mt-8">
              <CollectionRail
                title={bestsellers.title_en}
                subtitle={bestsellers.subtitle}
                products={bestsellers.products}
              />
            </div>
          )}

          {isBrowsing && (
            <div className="mt-8">
              <TrustBadges />
            </div>
          )}

          <div className="mt-8">
            {isBrowsing && (
              <h2 className="mb-4 font-display text-xl text-ink sm:text-2xl">All of today&apos;s catch</h2>
            )}
            {products.length === 0 ? (
              <EmptyState
                title="Nothing matches right now"
                description="Try another search term, or check back — the catch changes daily."
                illustration="/assets/illustrations/no-results.webp"
              />
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
      <WhatsAppButton phone={SITE.phoneHref.replace("tel:", "")} />
    </>
  );
}
