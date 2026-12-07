import type { Metadata } from "next";

import TabBar from "@/components/admin/TabBar";
import {
  BannerForm,
  CategoryImageForm,
  CollectionForm,
  CollectionProductPicker,
} from "@/components/admin/merchandising-forms";
import {
  Badge,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/dal";
import { listCategories, listProducts } from "@/lib/services/catalogue";
import { listBanners, listCollections } from "@/lib/services/merchandising-admin";
import { formatTimestamp } from "@/lib/format";

export const metadata: Metadata = { title: "Storefront" };

const TABS = [
  { value: "banners", label: "Banners" },
  { value: "collections", label: "Collections" },
  { value: "category-images", label: "Category images" },
] as const;

export default async function StorefrontPage({
  searchParams,
}: PageProps<"/admin/storefront">) {
  await requireAdmin();

  const { tab } = await searchParams;
  const current = TABS.some((t) => t.value === tab) ? (tab as string) : "banners";

  return (
    <>
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-medium tracking-tight text-text-strong">
          Storefront
        </h1>
        <p className="text-sm text-text-muted">
          Homepage and shop banners, curated collections, and category photos —
          everything a customer sees before they open a product.
        </p>
      </div>

      <TabBar basePath="/admin/storefront" current={current} tabs={TABS} />

      {current === "banners" && <BannersPanel />}
      {current === "collections" && <CollectionsPanel />}
      {current === "category-images" && <CategoryImagesPanel />}
    </>
  );
}

async function BannersPanel() {
  const banners = await listBanners();

  return (
    <div className="mt-6 space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Banners</CardTitle>
            <CardDescription>
              Shown in the homepage and shop carousel, in sort order. Inactive
              banners and ones outside their display window are hidden from
              customers automatically.
            </CardDescription>
          </div>
        </CardHeader>

        {banners.length > 0 ? (
          <div className="divide-y divide-line">
            {banners.map((banner) => (
              <details key={banner.id} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">
                      {banner.title ?? "Untitled banner"}
                    </span>
                    {!banner.is_active && <Badge tone="danger">Inactive</Badge>}
                    {banner.start_at && (
                      <Badge tone="neutral">From {formatTimestamp(banner.start_at)}</Badge>
                    )}
                    {banner.end_at && (
                      <Badge tone="neutral">Until {formatTimestamp(banner.end_at)}</Badge>
                    )}
                  </span>
                  <span className="text-xs text-text-faint group-open:hidden">Edit</span>
                  <span className="hidden text-xs text-text-faint group-open:inline">Close</span>
                </summary>
                <div className="border-t border-line bg-surface-muted px-5 py-4">
                  <BannerForm initial={banner} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState title="No banners yet" />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a banner</CardTitle>
        </CardHeader>
        <CardBody>
          <BannerForm />
        </CardBody>
      </Card>
    </div>
  );
}

async function CollectionsPanel() {
  const [collections, products] = await Promise.all([listCollections(), listProducts()]);

  return (
    <div className="mt-6 space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Collections</CardTitle>
            <CardDescription>
              Curated product rails such as &ldquo;Today&apos;s Fresh Catch&rdquo; or
              &ldquo;Bestsellers&rdquo;. Each rail shows its member products&apos; own photos.
            </CardDescription>
          </div>
        </CardHeader>

        {collections.length > 0 ? (
          <div className="divide-y divide-line">
            {collections.map((collection) => (
              <details key={collection.id} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">
                      {collection.title_en}
                    </span>
                    <code className="rounded bg-surface-sunken px-1.5 py-0.5 text-xs text-text-muted">
                      {collection.slug}
                    </code>
                    {!collection.is_active && <Badge tone="danger">Inactive</Badge>}
                  </span>
                  <span className="text-xs text-text-faint group-open:hidden">Edit</span>
                  <span className="hidden text-xs text-text-faint group-open:inline">Close</span>
                </summary>
                <div className="space-y-6 border-t border-line bg-surface-muted px-5 py-4">
                  <CollectionForm initial={collection} />
                  <div className="border-t border-line pt-4">
                    <p className="mb-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
                      Products
                    </p>
                    <CollectionProductPicker
                      collectionId={collection.id}
                      products={products}
                      members={collection.collection_products}
                    />
                  </div>
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState title="No collections yet" />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a collection</CardTitle>
        </CardHeader>
        <CardBody>
          <CollectionForm />
        </CardBody>
      </Card>
    </div>
  );
}

async function CategoryImagesPanel() {
  const categories = await listCategories();

  return (
    <div className="mt-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Category images</CardTitle>
            <CardDescription>
              The photo shown for each category tile on the homepage and in the
              shop&apos;s category filter.
            </CardDescription>
          </div>
        </CardHeader>

        {categories.length > 0 ? (
          <div className="divide-y divide-line">
            {categories.map((category) => (
              <div key={category.id} className="px-5 py-4">
                <CategoryImageForm
                  categoryId={category.id}
                  nameEn={category.name_en}
                  currentImagePath={category.image_path}
                />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No categories yet" description="Add one in Catalogue first." />
        )}
      </Card>
    </div>
  );
}
