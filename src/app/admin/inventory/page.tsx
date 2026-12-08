import type { Metadata } from "next";

import TabBar from "@/components/admin/TabBar";
import { ActionForm } from "@/components/admin/ActionForm";
import { StatusBadge } from "@/components/admin/StatTile";
import {
  AdjustStockForm,
  OfflineSaleForm,
  ReceiveStockForm,
  WastageForm,
} from "@/components/admin/inventory-forms";
import {
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Badge,
} from "@/components/ui/surfaces";
import { Table, TBody, TD, TDNum, TH, THNum, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { togglePublish } from "@/lib/actions/inventory";
import {
  listRecentBatches,
  listStockMovements,
  listStockOverview,
  stockStatus,
} from "@/lib/services/inventory";
import {
  formatBusinessDate,
  formatGrams,
  formatPaiseShort,
  formatTimestamp,
} from "@/lib/format";

export const metadata: Metadata = { title: "Inventory" };

const TABS = [
  { value: "stock", label: "Today's stock" },
  { value: "receive", label: "Receive" },
  { value: "adjust", label: "Sales & wastage" },
  { value: "ledger", label: "Ledger" },
] as const;

const MOVEMENT_LABELS: Record<string, string> = {
  receipt: "Received",
  reservation: "Held for checkout",
  reservation_release: "Hold released",
  sale_online: "Online sale",
  sale_offline: "Counter sale",
  wastage: "Wastage",
  adjustment: "Correction",
};

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  await requireAdmin();

  const { tab } = await searchParams;
  const current = TABS.some((t) => t.value === tab) ? (tab as string) : "stock";

  const stock = await listStockOverview();
  const products = stock.map((row) => ({ id: row.id, name_en: row.name_en }));

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Daily stock, procurement, counter sales and write-offs."
      />

      <TabBar basePath="/admin/inventory" current={current} tabs={TABS} />

      {current === "stock" && <StockPanel stock={stock} />}

      {current === "receive" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Record a receipt</CardTitle>
                <CardDescription>
                  Each receipt is its own batch, drawn down oldest first.
                </CardDescription>
              </div>
            </CardHeader>
            <CardBody>
              <ReceiveStockForm products={products} />
            </CardBody>
          </Card>

          <BatchesPanel />
        </div>
      )}

      {current === "adjust" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Counter sale</CardTitle>
            </CardHeader>
            <CardBody>
              <OfflineSaleForm products={products} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Wastage</CardTitle>
            </CardHeader>
            <CardBody>
              <WastageForm products={products} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stock correction</CardTitle>
            </CardHeader>
            <CardBody>
              <AdjustStockForm products={products} />
            </CardBody>
          </Card>
        </div>
      )}

      {current === "ledger" && <LedgerPanel />}
    </>
  );
}

function StockPanel({ stock }: { stock: Awaited<ReturnType<typeof listStockOverview>> }) {
  if (stock.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No active products"
          description="Add products in the catalogue before receiving stock."
        />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Today&apos;s catch</CardTitle>
          <CardDescription>
            Publishing is refused for anything with no available stock, so customers
            never see something they cannot buy.
          </CardDescription>
        </div>
      </CardHeader>

      {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
      <div className="space-y-2 p-3 sm:hidden">
        {stock.map((row) => {
          const status = stockStatus(row);
          const available = row.product_stock?.available_g ?? 0;
          const activeVariants = row.product_variants.filter((v) => v.is_active);

          return (
            <div key={row.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-text-strong">{row.name_en}</p>
                  {row.name_ta && <p className="text-xs text-text-faint">{row.name_ta}</p>}
                </div>
                {status === "out" ? (
                  <StatusBadge tone="alert" label="Out of stock" />
                ) : status === "low" ? (
                  <StatusBadge tone="warn" label="Low" />
                ) : (
                  <StatusBadge tone="ok" label="In stock" />
                )}
              </div>
              <p className="numeric mt-1.5 text-text-muted">
                {formatGrams(available)} available · {formatGrams(row.product_stock?.reserved_g ?? 0)}{" "}
                held · {formatGrams(row.product_stock?.sold_g ?? 0)} sold ·{" "}
                {formatGrams(row.product_stock?.wasted_g ?? 0)} wasted
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {activeVariants.length === 0 ? (
                  <span className="text-warning">No packs</span>
                ) : (
                  activeVariants
                    .map((v) => `${v.label}: ${Math.floor(available / v.pack_weight_g)}`)
                    .join(" · ")
                )}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Badge tone={row.is_available ? "success" : "neutral"}>
                  {row.is_available ? "Live" : "Hidden"}
                </Badge>
                <ActionForm
                  action={togglePublish}
                  fields={{
                    product_id: row.id,
                    available: String(!row.is_available),
                  }}
                  variant="ghost"
                  pendingLabel="…"
                >
                  {row.is_available ? "Unpublish" : "Publish"}
                </ActionForm>
              </div>
            </div>
          );
        })}
      </div>

      {/* Wider viewports: the dense table. */}
      <TableWrap className="hidden sm:block">
        <Table>
          <THead>
            <TR>
              <TH>Product</TH>
              <TH>Status</TH>
              <THNum>Available</THNum>
              <THNum>Held</THNum>
              <THNum>Sold</THNum>
              <THNum>Wasted</THNum>
              <TH>Packs</TH>
              <TH>On sale</TH>
            </TR>
          </THead>
          <TBody>
            {stock.map((row) => {
              const status = stockStatus(row);
              const available = row.product_stock?.available_g ?? 0;
              const activeVariants = row.product_variants.filter((v) => v.is_active);

              return (
                <TR key={row.id}>
                  <TD>
                    <span className="font-medium">{row.name_en}</span>
                    {row.name_ta && (
                      <span className="block text-xs text-text-faint">{row.name_ta}</span>
                    )}
                  </TD>
                  <TD>
                    {status === "out" ? (
                      <StatusBadge tone="alert" label="Out of stock" />
                    ) : status === "low" ? (
                      <StatusBadge tone="warn" label="Low" />
                    ) : (
                      <StatusBadge tone="ok" label="In stock" />
                    )}
                  </TD>
                  <TDNum>{formatGrams(available)}</TDNum>
                  <TDNum className="text-text-muted">
                    {formatGrams(row.product_stock?.reserved_g ?? 0)}
                  </TDNum>
                  <TDNum className="text-text-muted">
                    {formatGrams(row.product_stock?.sold_g ?? 0)}
                  </TDNum>
                  <TDNum className="text-text-muted">
                    {formatGrams(row.product_stock?.wasted_g ?? 0)}
                  </TDNum>
                  <TD className="text-xs text-text-muted">
                    {activeVariants.length === 0 ? (
                      <span className="text-warning">No packs</span>
                    ) : (
                      activeVariants
                        .map((v) => `${v.label}: ${Math.floor(available / v.pack_weight_g)}`)
                        .join(" · ")
                    )}
                  </TD>
                  <TD>
                    <div className="flex items-center gap-2">
                      <Badge tone={row.is_available ? "success" : "neutral"}>
                        {row.is_available ? "Live" : "Hidden"}
                      </Badge>
                      <ActionForm
                        action={togglePublish}
                        fields={{
                          product_id: row.id,
                          available: String(!row.is_available),
                        }}
                        variant="ghost"
                        pendingLabel="…"
                      >
                        {row.is_available ? "Unpublish" : "Publish"}
                      </ActionForm>
                    </div>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </TableWrap>
    </Card>
  );
}

async function BatchesPanel() {
  const batches = await listRecentBatches(20);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Recent batches</CardTitle>
          <CardDescription>Procurement cost is retained per batch.</CardDescription>
        </div>
      </CardHeader>

      {batches.length > 0 ? (
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Product</TH>
                <TH>Source</TH>
                <THNum>In</THNum>
                <THNum>Left</THNum>
                <THNum>Cost / kg</THNum>
              </TR>
            </THead>
            <TBody>
              {batches.map((batch) => (
                <TR key={batch.id}>
                  <TD className="whitespace-nowrap text-text-muted">
                    {formatBusinessDate(batch.business_date)}
                  </TD>
                  <TD className="font-medium">{batch.products?.name_en ?? "—"}</TD>
                  <TD className="text-text-muted">{batch.source_name ?? "—"}</TD>
                  <TDNum>{formatGrams(batch.received_qty_g)}</TDNum>
                  <TDNum>{formatGrams(batch.remaining_g ?? 0)}</TDNum>
                  <TDNum className="text-text-muted">
                    {batch.procurement_cost_paise_per_kg
                      ? formatPaiseShort(batch.procurement_cost_paise_per_kg)
                      : "—"}
                  </TDNum>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      ) : (
        <EmptyState title="No batches recorded yet" />
      )}
    </Card>
  );
}

async function LedgerPanel() {
  const movements = await listStockMovements(100);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Stock movement ledger</CardTitle>
          <CardDescription>
            Append-only. Every change to stock writes one row here.
          </CardDescription>
        </div>
      </CardHeader>

      {movements.length > 0 ? (
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>When</TH>
                <TH>Product</TH>
                <TH>Movement</TH>
                <THNum>Change</THNum>
                <TH>Note</TH>
              </TR>
            </THead>
            <TBody>
              {movements.map((movement) => (
                <TR key={movement.id}>
                  <TD className="whitespace-nowrap text-text-muted">
                    {formatTimestamp(movement.created_at)}
                  </TD>
                  <TD className="font-medium">{movement.products?.name_en ?? "—"}</TD>
                  <TD className="text-text-muted">
                    {MOVEMENT_LABELS[movement.movement_type] ?? movement.movement_type}
                  </TD>
                  <TDNum className={movement.qty_g < 0 ? "text-danger" : "text-success"}>
                    {movement.qty_g > 0 ? "+" : "−"}
                    {formatGrams(Math.abs(movement.qty_g))}
                  </TDNum>
                  <TD className="max-w-xs truncate text-xs text-text-faint">
                    {movement.note ?? "—"}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      ) : (
        <EmptyState title="The ledger is empty" />
      )}
    </Card>
  );
}
