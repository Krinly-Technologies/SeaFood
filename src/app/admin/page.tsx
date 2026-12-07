import type { Metadata } from "next";
import Link from "next/link";

import StatTile, { StatusBadge } from "@/components/admin/StatTile";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
} from "@/components/ui/surfaces";
import { Table, TBody, TD, TDNum, TH, THNum, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { listStockOverview, listRecentBatches, stockStatus } from "@/lib/services/inventory";
import { listUpcomingSlots, listRiders } from "@/lib/services/delivery";
import {
  formatBusinessDate,
  formatGrams,
  formatPaiseShort,
  formatSlotWindow,
} from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  await requireAdmin();

  // Four parallel round trips rather than a query per card.
  const [stock, slots, riders, batches] = await Promise.all([
    listStockOverview(),
    listUpcomingSlots(3),
    listRiders(),
    listRecentBatches(8),
  ]);

  const published = stock.filter((row) => row.is_available);
  const outOfStock = stock.filter((row) => stockStatus(row) === "out");
  const lowStock = stock.filter((row) => stockStatus(row) === "low");
  const needsAttention = [...outOfStock, ...lowStock];

  const totalAvailableG = stock.reduce(
    (sum, row) => sum + (row.product_stock?.available_g ?? 0),
    0,
  );
  const totalReservedG = stock.reduce(
    (sum, row) => sum + (row.product_stock?.reserved_g ?? 0),
    0,
  );

  const bookableSlots = slots.filter((slot) => slot.is_bookable);
  const activeRiders = riders.filter((rider) => rider.is_active);

  return (
    <>
      <PageHeader
        title="Today at the stall"
        description="Live catalogue, stock and delivery capacity."
        actions={
          <Button asChild size="sm">
            <Link href="/admin/inventory?tab=receive">Receive stock</Link>
          </Button>
        }
      />

      <section
        aria-label="Key numbers"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          label="On sale now"
          value={published.length}
          unit={`of ${stock.length} products`}
          hint={published.length === 0 ? "Nothing is published yet" : undefined}
          status={
            published.length === 0
              ? { tone: "alert", label: "None" }
              : { tone: "ok", label: "Live" }
          }
        />

        <StatTile
          label="Stock available"
          value={formatGrams(totalAvailableG)}
          hint={
            totalReservedG > 0
              ? `${formatGrams(totalReservedG)} held by live checkouts`
              : "Nothing held by checkouts"
          }
        />

        <StatTile
          label="Needs restocking"
          value={needsAttention.length}
          unit="products"
          hint={
            outOfStock.length > 0
              ? `${outOfStock.length} out, ${lowStock.length} running low`
              : "All above threshold"
          }
          status={
            outOfStock.length > 0
              ? { tone: "alert", label: "Out" }
              : lowStock.length > 0
                ? { tone: "warn", label: "Low" }
                : { tone: "ok", label: "Fine" }
          }
        />

        <StatTile
          label="Bookable slots"
          value={bookableSlots.length}
          unit="next 3 days"
          hint={`${activeRiders.length} rider${activeRiders.length === 1 ? "" : "s"} active`}
          status={
            bookableSlots.length === 0
              ? { tone: "alert", label: "None" }
              : activeRiders.length === 0
                ? { tone: "warn", label: "No riders" }
                : { tone: "ok", label: "Open" }
          }
        />
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Stock needing attention</CardTitle>
            <CardDescription>
              Below its own low-stock threshold, or sold out entirely.
            </CardDescription>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href="/admin/inventory">Manage inventory</Link>
          </Button>
        </CardHeader>

        {needsAttention.length > 0 ? (
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>Product</TH>
                  <TH>Status</TH>
                  <THNum>Available</THNum>
                  <THNum>Threshold</THNum>
                  <TH>On sale</TH>
                </TR>
              </THead>
              <TBody>
                {needsAttention.map((row) => {
                  const status = stockStatus(row);
                  return (
                    <TR key={row.id}>
                      <TD className="font-medium">{row.name_en}</TD>
                      <TD>
                        <StatusBadge
                          tone={status === "out" ? "alert" : "warn"}
                          label={status === "out" ? "Out of stock" : "Low"}
                        />
                      </TD>
                      <TDNum>{formatGrams(row.product_stock?.available_g ?? 0)}</TDNum>
                      <TDNum className="text-text-muted">
                        {formatGrams(row.low_stock_threshold_g)}
                      </TDNum>
                      <TD className="text-text-muted">{row.is_available ? "Yes" : "No"}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        ) : (
          <EmptyState
            title="Every product is above its threshold"
            description="Thresholds are set per product in the catalogue."
          />
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Next delivery slots</CardTitle>
              <CardDescription>
                Capacity is the lowest of slot, rider and kitchen limits.
              </CardDescription>
            </div>
            <Button asChild variant="secondary" size="sm">
              <Link href="/admin/delivery?tab=slots">All slots</Link>
            </Button>
          </CardHeader>

          {slots.length > 0 ? (
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>Date</TH>
                    <TH>Window</TH>
                    <THNum>Left</THNum>
                    <TH>State</TH>
                  </TR>
                </THead>
                <TBody>
                  {slots.slice(0, 8).map((slot) => (
                    <TR key={slot.slot_id}>
                      <TD className="whitespace-nowrap text-text-muted">
                        {formatBusinessDate(slot.slot_date)}
                      </TD>
                      <TD className="whitespace-nowrap">
                        {formatSlotWindow(slot.start_time, slot.end_time)}
                      </TD>
                      <TDNum>
                        {slot.remaining}
                        <span className="text-text-faint"> / {slot.capacity}</span>
                      </TDNum>
                      <TD>
                        {slot.is_bookable ? (
                          <StatusBadge tone="ok" label="Open" />
                        ) : (
                          <StatusBadge
                            tone="warn"
                            label={slot.unavailable_reason ?? "Closed"}
                          />
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          ) : (
            <EmptyState
              title="No slots in the next few days"
              description="Add a slot template, or check the opening hours and closures."
              action={
                <Button asChild size="sm">
                  <Link href="/admin/delivery?tab=templates">Slot templates</Link>
                </Button>
              }
            />
          )}
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent receipts</CardTitle>
              <CardDescription>Procurement cost is kept per batch.</CardDescription>
            </div>
          </CardHeader>

          {batches.length > 0 ? (
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>Product</TH>
                    <TH>Source</TH>
                    <THNum>Received</THNum>
                    <THNum>Left</THNum>
                    <THNum>Cost / kg</THNum>
                  </TR>
                </THead>
                <TBody>
                  {batches.map((batch) => (
                    <TR key={batch.id}>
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
            <EmptyState
              title="No stock received yet"
              action={
                <Button asChild size="sm">
                  <Link href="/admin/inventory?tab=receive">Receive stock</Link>
                </Button>
              }
            />
          )}
        </Card>
      </div>
    </>
  );
}
