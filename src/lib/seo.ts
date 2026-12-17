import type { StorefrontProductDetail } from "@/lib/services/storefront";
import { publicImageUrl, resolveStorefrontImage } from "@/lib/format";
import { SITE } from "@/lib/site";

// Shared SEO primitives: canonical URLs, a meta-description truncator, and
// JSON-LD builders. Every builder returns real data only — no fabricated
// ratings, reviews, discounts or certifications (see CLAUDE.md / the SEO
// brief this module implements).

export function canonicalUrl(path: string): string {
  return `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;
}

// Truncates to the nearest word boundary rather than mid-word, and never
// pads a short string out to `max`.
export function metaDescription(
  text: string | null | undefined,
  fallback: string,
  max = 155,
): string {
  const source = (text && text.trim().length > 0 ? text : fallback).trim();
  if (source.length <= max) return source;
  const cut = source.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE.url}/#organization`,
    name: SITE.name,
    // The business traded under this name for years before this domain —
    // keeps it discoverable under the old name without presenting two
    // unexplained brands. See SITE's own comment in src/lib/site.ts.
    alternateName: SITE.historicalName,
    url: SITE.url,
    logo: `${SITE.url}/assets/brand/icon-512.png`,
    founder: { "@type": "Person", name: SITE.founder },
    contactPoint: {
      "@type": "ContactPoint",
      telephone: SITE.phoneHref.replace("tel:", ""),
      contactType: "customer service",
      areaServed: "IN",
      availableLanguage: ["en", "ta"],
    },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE.url}/#website`,
    url: SITE.url,
    name: SITE.name,
    publisher: { "@id": `${SITE.url}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE.url}/shop?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

// LocalBusiness, not the layout's previous "SeafoodRestaurant" — this is a
// delivery-only retailer, not a dine-in restaurant, and schema.org's
// SeafoodRestaurant subtype implies the wrong UX to a crawler/rich-result.
// The street address below is the real one given for this business — not
// invented — but geographic coordinates are deliberately left out: the only
// verified lat/lng lives in the `store_profile` table, set by the admin via
// /admin/settings, and this function has no database access (it's called
// from the root layout, on every page, and must never gain a DB dependency
// just for an optional JSON-LD field). `areaServed` is stated as a
// description, not a fabricated geofence, for the same reason.
const SCHEMA_DAY_OF_WEEK = [
  "https://schema.org/Sunday",
  "https://schema.org/Monday",
  "https://schema.org/Tuesday",
  "https://schema.org/Wednesday",
  "https://schema.org/Thursday",
  "https://schema.org/Friday",
  "https://schema.org/Saturday",
] as const;

export type StoreHoursRow = {
  day_of_week: number;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
};

// `details` is deliberately optional: the root layout (every page) calls
// this with none, since it has no database access to call (see the comment
// below on why). Only /delivery-areas — which already fetches store_profile/
// store_hours for its own content — passes real, admin-entered geo
// coordinates and hours, making its copy of this JSON-LD the most complete.
// Never fabricated: a caller with no real data simply omits `details`.
export function localBusinessJsonLd(details?: {
  geo?: { latitude: number; longitude: number } | null;
  hours?: StoreHoursRow[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${SITE.url}/#business`,
    name: SITE.name,
    alternateName: SITE.historicalName,
    url: SITE.url,
    telephone: SITE.phoneHref.replace("tel:", ""),
    image: `${SITE.url}/assets/fish-animation/backgrounds/hero.png`,
    address: {
      "@type": "PostalAddress",
      streetAddress: SITE.address.line,
      addressLocality: SITE.address.city,
      addressRegion: SITE.address.state,
      postalCode: SITE.address.pincode,
      addressCountry: SITE.address.country,
    },
    areaServed: `Within ${SITE.deliveryRadiusKm} km of Mambakkam, Chennai`,
    founder: { "@type": "Person", name: SITE.founder },
    ...(details?.geo
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: details.geo.latitude,
            longitude: details.geo.longitude,
          },
        }
      : {}),
    ...(details?.hours && details.hours.length > 0
      ? {
          openingHoursSpecification: details.hours
            .filter((row) => !row.is_closed && row.open_time && row.close_time)
            .map((row) => ({
              "@type": "OpeningHoursSpecification",
              dayOfWeek: SCHEMA_DAY_OF_WEEK[row.day_of_week],
              opens: row.open_time!.slice(0, 5),
              closes: row.close_time!.slice(0, 5),
            })),
        }
      : {}),
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function productImageUrl(product: StorefrontProductDetail): string | undefined {
  const primary =
    product.product_images.find((img) => img.is_primary) ?? product.product_images[0];
  if (primary) return publicImageUrl(primary.storage_path);
  const categoryImagePath = product.categories?.image_path;
  return categoryImagePath ? resolveStorefrontImage(categoryImagePath) : undefined;
}

// Price = the cheapest active pack, in rupees (schema.org wants a decimal
// string, not integer paise). Availability reflects real, live stock via the
// same product_variants.is_sellable the storefront already uses to grey out
// an "Add to cart" button — never hardcoded "InStock".
export function productJsonLd(product: StorefrontProductDetail, categoryName?: string) {
  const activeVariants = product.product_variants.filter((v) => v.is_active);
  const cheapest = activeVariants.reduce<typeof activeVariants[number] | null>(
    (min, v) => (min === null || v.price_paise < min.price_paise ? v : min),
    null,
  );
  const inStock = activeVariants.some((v) => v.is_sellable);
  const url = canonicalUrl(`/shop/${product.slug}`);
  const image = productImageUrl(product);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name_en,
    description: metaDescription(
      product.meta_description ?? product.description_en,
      product.name_en,
      500,
    ),
    url,
    ...(image ? { image } : {}),
    ...(categoryName ? { category: categoryName } : {}),
    ...(cheapest
      ? {
          offers: {
            "@type": "Offer",
            url,
            priceCurrency: "INR",
            price: (cheapest.price_paise / 100).toFixed(2),
            availability: inStock
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            itemCondition: "https://schema.org/NewCondition",
          },
        }
      : {}),
  };
}
