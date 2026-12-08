import type { Metadata } from "next";
import { notFound } from "next/navigation";

import Breadcrumbs from "@/components/storefront/Breadcrumbs";
import ShopListing from "@/components/storefront/ShopListing";
import { canonicalUrl, breadcrumbJsonLd, metaDescription } from "@/lib/seo";
import { getStorefrontCategory } from "@/lib/services/storefront";

type Params = { slug: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await getStorefrontCategory(slug);
  if (!category) return { title: "Category" };

  const title = category.meta_title ?? `${category.name_en} — Fresh & Delivered`;
  const description = metaDescription(
    category.meta_description ?? category.description,
    `Fresh ${category.name_en.toLowerCase()} in Chennai, cleaned and cut to order, delivered on a slot you choose.`,
  );

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl(`/shop/category/${category.slug}`) },
    openGraph: { title, description, url: canonicalUrl(`/shop/category/${category.slug}`) },
  };
}

export default async function CategoryPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const category = await getStorefrontCategory(slug);
  if (!category) notFound();

  const breadcrumbItems = [
    { name: "Home", url: canonicalUrl("/") },
    { name: "Shop", url: canonicalUrl("/shop") },
    { name: category.name_en, url: canonicalUrl(`/shop/category/${category.slug}`) },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(breadcrumbItems)) }}
      />
      <ShopListing
        categorySlug={category.slug}
        heading={category.name_en}
        subheading={category.description ?? "Fresh today, cleaned and cut to order."}
        breadcrumb={
          <Breadcrumbs
            theme="navy"
            items={[
              { name: "Home", href: "/" },
              { name: "Shop", href: "/shop" },
              { name: category.name_en, href: `/shop/category/${category.slug}` },
            ]}
          />
        }
      />
    </>
  );
}
