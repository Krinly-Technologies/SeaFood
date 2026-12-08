import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { ActionForm } from "@/components/admin/ActionForm";
import { StatusBadge } from "@/components/admin/StatTile";
import ImageUploader from "@/components/admin/ImageUploader";
import {
  ComboItemForm,
  ProductCutForm,
  ProductForm,
  VariantForm,
} from "@/components/admin/catalogue-forms";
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
import {
  deactivateVariant,
  deleteProductImage,
  removeComboItem,
  removeProductCuttingOption,
  setPrimaryImage,
} from "@/lib/actions/catalogue";
import { togglePublish } from "@/lib/actions/inventory";
import {
  getProductDetail,
  getProductNamesByIds,
  listCategories,
  listComboEligibleProducts,
  listCuttingOptions,
} from "@/lib/services/catalogue";
import { formatGrams, formatPaiseShort, publicImageUrl } from "@/lib/format";

export const metadata: Metadata = { title: "Product" };

export default async function ProductDetailPage({
  params,
}: PageProps<"/admin/catalogue/[productId]">) {
  await requireAdmin();

  const { productId } = await params;
  const product = await getProductDetail(productId);

  if (!product) notFound();

  const [categories, allCuts, comboEligibleProducts] = await Promise.all([
    listCategories(),
    listCuttingOptions(),
    product.is_combo ? listComboEligibleProducts(product.id) : Promise.resolve([]),
  ]);

  const available = product.product_stock?.available_g ?? 0;
  const assignedCutIds = new Set(product.product_cutting_options.map((c) => c.cutting_option_id));
  const unassignedCuts = allCuts.filter((cut) => cut.is_active && !assignedCutIds.has(cut.id));
  const variants = [...product.product_variants].sort((a, b) => a.sort_order - b.sort_order);
  const comboItems = [...(product.combo_items ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const comboComponentIds = new Set(comboItems.map((c) => c.component_product_id));
  const availableComboComponents = comboEligibleProducts.filter(
    (p) => !comboComponentIds.has(p.id),
  );
  const comboComponentNames = await getProductNamesByIds([...comboComponentIds]);
  const images = [...product.product_images].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
  );

  return (
    <>
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/admin/catalogue">
            <ArrowLeft aria-hidden />
            All products
          </Link>
        </Button>

        <PageHeader
          title={product.name_en}
          description={`${product.categories?.name_en ?? "Uncategorised"} · ${formatGrams(
            available,
          )} available`}
          actions={
            <div className="flex items-center gap-2">
              <Badge tone={product.is_available ? "success" : "neutral"}>
                {product.is_available ? "On sale" : "Hidden"}
              </Badge>
              <ActionForm
                action={togglePublish}
                fields={{ product_id: product.id, available: String(!product.is_available) }}
                variant="secondary"
              >
                {product.is_available ? "Remove from sale" : "Publish"}
              </ActionForm>
            </div>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Weight packs</CardTitle>
                <CardDescription>
                  Every pack draws on this fish&apos;s single pool of raw stock.
                </CardDescription>
              </div>
            </CardHeader>

            {variants.length > 0 ? (
              <>
                {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
                <div className="space-y-2 p-3 sm:hidden">
                  {variants.map((variant) => (
                    <div
                      key={variant.id}
                      className="space-y-1.5 rounded-xl border border-line bg-surface p-3 text-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-text-strong">{variant.label}</p>
                        {variant.is_active ? (
                          <StatusBadge tone="ok" label="Active" />
                        ) : (
                          <Badge tone="neutral">Inactive</Badge>
                        )}
                      </div>
                      <p className="numeric text-text-muted">
                        {formatGrams(variant.pack_weight_g)} · {formatPaiseShort(variant.price_paise)}
                        {variant.cleaning_charge_paise > 0
                          ? ` + ${formatPaiseShort(variant.cleaning_charge_paise)} cleaning`
                          : ""}
                      </p>
                      <p className="text-xs text-text-faint">
                        {Math.floor(available / variant.pack_weight_g)} packs sellable now
                      </p>
                      {variant.is_active && (
                        <ActionForm
                          action={deactivateVariant}
                          fields={{ id: variant.id, product_id: product.id }}
                          variant="ghost"
                          confirm={`Deactivate "${variant.label}"? Past orders keep it, but customers will no longer see it.`}
                        >
                          Deactivate
                        </ActionForm>
                      )}
                    </div>
                  ))}
                </div>

                {/* Wider viewports: the dense table. */}
                <TableWrap className="hidden sm:block">
                  <Table>
                    <THead>
                      <TR>
                        <TH>Pack</TH>
                        <THNum>Draws</THNum>
                        <THNum>Price</THNum>
                        <THNum>Cleaning</THNum>
                        <THNum>Sellable now</THNum>
                        <TH>State</TH>
                        <TH aria-label="Actions" />
                      </TR>
                    </THead>
                    <TBody>
                      {variants.map((variant) => (
                        <TR key={variant.id}>
                          <TD className="font-medium">{variant.label}</TD>
                          <TDNum className="text-text-muted">
                            {formatGrams(variant.pack_weight_g)}
                          </TDNum>
                          <TDNum>{formatPaiseShort(variant.price_paise)}</TDNum>
                          <TDNum className="text-text-muted">
                            {variant.cleaning_charge_paise > 0
                              ? formatPaiseShort(variant.cleaning_charge_paise)
                              : "—"}
                          </TDNum>
                          <TDNum>
                            {Math.floor(available / variant.pack_weight_g)}
                            <span className="text-text-faint"> packs</span>
                          </TDNum>
                          <TD>
                            {variant.is_active ? (
                              <StatusBadge tone="ok" label="Active" />
                            ) : (
                              <Badge tone="neutral">Inactive</Badge>
                            )}
                          </TD>
                          <TD>
                            {variant.is_active && (
                              <ActionForm
                                action={deactivateVariant}
                                fields={{ id: variant.id, product_id: product.id }}
                                variant="ghost"
                                confirm={`Deactivate "${variant.label}"? Past orders keep it, but customers will no longer see it.`}
                              >
                                Deactivate
                              </ActionForm>
                            )}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </TableWrap>
              </>
            ) : (
              <EmptyState
                title="No packs yet"
                description="A product needs at least one pack before it can be sold."
              />
            )}

            <CardBody className="border-t border-line bg-surface-muted">
              <details>
                <summary className="cursor-pointer text-sm font-medium text-text-strong">
                  Add a pack
                </summary>
                <div className="pt-4">
                  <VariantForm productId={product.id} />
                </div>
              </details>
            </CardBody>
          </Card>

          {product.is_combo && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Combo components</CardTitle>
                  <CardDescription>
                    What one combo pack actually consumes. Each component is drawn from its
                    own real stock, exactly as if it were sold on its own — the combo&apos;s
                    pack weight above is kept in sync automatically.
                  </CardDescription>
                </div>
              </CardHeader>

              {comboItems.length > 0 ? (
                <div className="divide-y divide-line">
                  {comboItems.map((item) => (
                    <div
                      key={item.component_product_id}
                      className="flex items-center justify-between gap-3 px-5 py-4"
                    >
                      <span className="text-sm font-medium text-text-strong">
                        {item.display_label ??
                          comboComponentNames.get(item.component_product_id) ??
                          "Unknown product"}{" "}
                        <span className="font-normal text-text-muted">
                          — {formatGrams(item.component_pack_weight_g)}
                        </span>
                      </span>
                      <ActionForm
                        action={removeComboItem}
                        fields={{
                          combo_product_id: product.id,
                          component_product_id: item.component_product_id,
                        }}
                        variant="ghost"
                        confirm="Remove this component from the combo?"
                      >
                        Remove
                      </ActionForm>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No components yet"
                  description="Add at least one component before this combo can be sold."
                />
              )}

              {availableComboComponents.length > 0 && (
                <CardBody className="border-t border-line bg-surface-muted">
                  <p className="mb-3 text-sm font-medium text-text-strong">Add a component</p>
                  <ComboItemForm comboProductId={product.id} options={availableComboComponents} />
                </CardBody>
              )}
            </Card>
          )}

          {!product.is_combo && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Cutting options</CardTitle>
                <CardDescription>
                  Only the cuts listed here can be ordered for this fish — the database
                  rejects anything else.
                </CardDescription>
              </div>
            </CardHeader>

            {product.product_cutting_options.length > 0 ? (
              <div className="divide-y divide-line">
                {product.product_cutting_options.map((cut) => (
                  <div key={cut.cutting_option_id} className="space-y-3 px-5 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-medium text-text-strong">
                        {cut.cutting_options?.name_en ?? "Unknown cut"}
                        {cut.is_default && <Badge tone="accent">Default</Badge>}
                      </span>
                      <ActionForm
                        action={removeProductCuttingOption}
                        fields={{
                          product_id: product.id,
                          cutting_option_id: cut.cutting_option_id,
                        }}
                        variant="ghost"
                        confirm="Remove this cut from the product? It will stop being orderable."
                      >
                        Remove
                      </ActionForm>
                    </div>
                    <ProductCutForm
                      productId={product.id}
                      options={allCuts}
                      initial={{
                        cutting_option_id: cut.cutting_option_id,
                        extra_charge_paise: cut.extra_charge_paise,
                        yield_pct: cut.yield_pct === null ? null : Number(cut.yield_pct),
                        is_default: cut.is_default,
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No cuts enabled"
                description="Customers will be able to order this fish only as it is."
              />
            )}

            {unassignedCuts.length > 0 && (
              <CardBody className="border-t border-line bg-surface-muted">
                <p className="mb-3 text-sm font-medium text-text-strong">Enable another cut</p>
                <ProductCutForm productId={product.id} options={unassignedCuts} />
              </CardBody>
            )}
          </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Photos</CardTitle>
            </CardHeader>

            {images.length > 0 ? (
              <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {images.map((image) => (
                  <figure key={image.id} className="space-y-2">
                    <div className="relative aspect-4/3 overflow-hidden rounded-lg bg-surface-sunken">
                      <Image
                        src={publicImageUrl(image.storage_path)}
                        alt={image.alt_text ?? ""}
                        fill
                        sizes="(max-width: 640px) 50vw, 240px"
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                    <figcaption className="flex items-center justify-between gap-2">
                      {image.is_primary ? (
                        <Badge tone="accent">Main</Badge>
                      ) : (
                        <ActionForm
                          action={setPrimaryImage}
                          fields={{ image_id: image.id, product_id: product.id }}
                          variant="ghost"
                        >
                          Make main
                        </ActionForm>
                      )}
                      <ActionForm
                        action={deleteProductImage}
                        fields={{
                          image_id: image.id,
                          product_id: product.id,
                          storage_path: image.storage_path,
                        }}
                        variant="ghost"
                        confirm="Delete this photo?"
                      >
                        Delete
                      </ActionForm>
                    </figcaption>
                  </figure>
                ))}
              </CardBody>
            ) : (
              <EmptyState title="No photos yet" />
            )}

            <CardBody className="border-t border-line bg-surface-muted">
              <ImageUploader productId={product.id} />
            </CardBody>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Product details</CardTitle>
          </CardHeader>
          <CardBody>
            <ProductForm
              categories={categories}
              initial={{
                id: product.id,
                category_id: product.category_id,
                slug: product.slug,
                name_en: product.name_en,
                name_ta: product.name_ta,
                description_en: product.description_en,
                description_ta: product.description_ta,
                meta_title: product.meta_title,
                meta_description: product.meta_description,
                gross_weight_g: product.gross_weight_g,
                net_weight_min_g: product.net_weight_min_g,
                net_weight_max_g: product.net_weight_max_g,
                low_stock_threshold_g: product.low_stock_threshold_g,
                sort_order: product.sort_order,
                is_active: product.is_active,
                is_combo: product.is_combo,
              }}
            />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
