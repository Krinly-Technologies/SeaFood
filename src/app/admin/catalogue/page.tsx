import type { Metadata } from "next";
import Link from "next/link";

import TabBar from "@/components/admin/TabBar";
import { CategoryForm, CuttingOptionForm, ProductForm } from "@/components/admin/catalogue-forms";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
} from "@/components/ui/surfaces";
import { Table, TBody, TD, TDNum, TH, THNum, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { listCategories, listCuttingOptions, listProducts } from "@/lib/services/catalogue";
import { formatGrams, formatPaiseShort } from "@/lib/format";

export const metadata: Metadata = { title: "Catalogue" };

const TABS = [
  { value: "products", label: "Products" },
  { value: "categories", label: "Categories" },
  { value: "cuts", label: "Cutting options" },
] as const;

export default async function CataloguePage({ searchParams }: PageProps<"/admin/catalogue">) {
  await requireAdmin();

  const { tab } = await searchParams;
  const current = TABS.some((t) => t.value === tab) ? (tab as string) : "products";

  return (
    <>
      <PageHeader
        title="Catalogue"
        description="Products, weight packs, cutting options and categories."
      />

      <TabBar basePath="/admin/catalogue" current={current} tabs={TABS} />

      {current === "products" && <ProductsPanel />}
      {current === "categories" && <CategoriesPanel />}
      {current === "cuts" && <CutsPanel />}
    </>
  );
}

async function ProductsPanel() {
  const [products, categories] = await Promise.all([listProducts(), listCategories()]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Products</CardTitle>
            <CardDescription>
              Open a product to manage its packs, cutting options and photos.
            </CardDescription>
          </div>
        </CardHeader>

        {products.length > 0 ? (
          <>
            {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
            <div className="space-y-2 p-3 sm:hidden">
              {products.map((product) => {
                const activeVariants = product.product_variants.filter((v) => v.is_active);
                const cheapest = activeVariants.reduce<number | null>(
                  (min, v) => (min === null || v.price_paise < min ? v.price_paise : min),
                  null,
                );

                return (
                  <Link
                    key={product.id}
                    href={`/admin/catalogue/${product.id}`}
                    className="block rounded-xl border border-line bg-surface p-3 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-text-strong">
                          {product.name_en}
                          {product.is_combo && (
                            <Badge tone="accent" className="ml-2">
                              Combo
                            </Badge>
                          )}
                        </p>
                        <p className="text-xs text-text-faint">
                          {product.categories?.name_en ?? "—"}
                        </p>
                      </div>
                      <span className="numeric shrink-0 text-right font-medium text-text-strong">
                        {cheapest === null ? "—" : formatPaiseShort(cheapest)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {!product.is_active && <Badge tone="danger">Inactive</Badge>}
                        <Badge tone={product.is_available ? "success" : "neutral"}>
                          {product.is_available ? "On sale" : "Hidden"}
                        </Badge>
                      </div>
                      <span className="text-xs text-text-faint">
                        {formatGrams(product.product_stock?.available_g ?? 0)} in stock
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Wider viewports: the dense table. */}
            <TableWrap className="hidden sm:block">
              <Table>
                <THead>
                  <TR>
                    <TH>Product</TH>
                    <TH>Category</TH>
                    <TH>Packs</TH>
                    <THNum>Price from</THNum>
                    <THNum>In stock</THNum>
                    <TH>State</TH>
                    <TH aria-label="Actions" />
                  </TR>
                </THead>
                <TBody>
                  {products.map((product) => {
                    const activeVariants = product.product_variants.filter((v) => v.is_active);
                    const cheapest = activeVariants.reduce<number | null>(
                      (min, v) => (min === null || v.price_paise < min ? v.price_paise : min),
                      null,
                    );

                    return (
                      <TR key={product.id}>
                        <TD>
                          <Link
                            href={`/admin/catalogue/${product.id}`}
                            className="font-medium underline-offset-2 hover:underline"
                          >
                            {product.name_en}
                          </Link>
                          {product.is_combo && (
                            <Badge tone="accent" className="ml-2">
                              Combo
                            </Badge>
                          )}
                          {product.name_ta && (
                            <span className="block text-xs text-text-faint">
                              {product.name_ta}
                            </span>
                          )}
                        </TD>
                        <TD className="text-text-muted">{product.categories?.name_en ?? "—"}</TD>
                        <TD className="text-xs text-text-muted">
                          {activeVariants.length === 0 ? (
                            <span className="text-warning">None yet</span>
                          ) : (
                            activeVariants.map((v) => v.label).join(" · ")
                          )}
                        </TD>
                        <TDNum>{cheapest === null ? "—" : formatPaiseShort(cheapest)}</TDNum>
                        <TDNum className="text-text-muted">
                          {formatGrams(product.product_stock?.available_g ?? 0)}
                        </TDNum>
                        <TD>
                          <div className="flex flex-wrap gap-1">
                            {!product.is_active && <Badge tone="danger">Inactive</Badge>}
                            <Badge tone={product.is_available ? "success" : "neutral"}>
                              {product.is_available ? "On sale" : "Hidden"}
                            </Badge>
                          </div>
                        </TD>
                        <TD>
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/admin/catalogue/${product.id}`}>Manage</Link>
                          </Button>
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </TableWrap>
          </>
        ) : (
          <EmptyState
            title="No products yet"
            description="Create a category first, then add your first fish below."
          />
        )}
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Add a product</CardTitle>
            <CardDescription>
              Prices and pack sizes are set per pack once the product exists.
            </CardDescription>
          </div>
        </CardHeader>
        <CardBody>
          {categories.length > 0 ? (
            <ProductForm categories={categories} />
          ) : (
            <p className="text-sm text-text-muted">
              Add a category first — every product belongs to one.
            </p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

async function CategoriesPanel() {
  const categories = await listCategories();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Categories</CardTitle>
        </CardHeader>

        {categories.length > 0 ? (
          <div className="divide-y divide-line">
            {categories.map((category) => (
              <details key={category.id} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">
                      {category.name_en}
                    </span>
                    {category.name_ta && (
                      <span className="text-xs text-text-faint">{category.name_ta}</span>
                    )}
                    {!category.is_active && <Badge tone="danger">Inactive</Badge>}
                  </span>
                  <span className="text-xs text-text-faint group-open:hidden">Edit</span>
                  <span className="hidden text-xs text-text-faint group-open:inline">Close</span>
                </summary>
                <div className="border-t border-line bg-surface-muted px-5 py-4">
                  <CategoryForm initial={category} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState title="No categories yet" />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a category</CardTitle>
        </CardHeader>
        <CardBody>
          <CategoryForm />
        </CardBody>
      </Card>
    </div>
  );
}

async function CutsPanel() {
  const options = await listCuttingOptions();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cutting options</CardTitle>
            <CardDescription>
              The shop-wide list of cuts. Which ones apply to a given fish is set on
              that product — a cut that is not listed there cannot be ordered.
            </CardDescription>
          </div>
        </CardHeader>

        {options.length > 0 ? (
          <div className="divide-y divide-line">
            {options.map((option) => (
              <details key={option.id} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text-strong">
                      {option.name_en}
                    </span>
                    <code className="rounded bg-surface-sunken px-1.5 py-0.5 text-xs text-text-muted">
                      {option.code}
                    </code>
                    {!option.is_active && <Badge tone="danger">Inactive</Badge>}
                  </span>
                  <span className="text-xs text-text-faint group-open:hidden">Edit</span>
                  <span className="hidden text-xs text-text-faint group-open:inline">Close</span>
                </summary>
                <div className="border-t border-line bg-surface-muted px-5 py-4">
                  <CuttingOptionForm initial={option} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState title="No cutting options yet" />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a cutting option</CardTitle>
        </CardHeader>
        <CardBody>
          <CuttingOptionForm />
        </CardBody>
      </Card>
    </div>
  );
}
