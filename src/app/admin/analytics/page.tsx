import type { Metadata } from "next";

import StatTile from "@/components/admin/StatTile";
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
import { getAdminSummary, listProductPerformance, listRevenueDaily } from "@/lib/services/analytics";
import { formatBusinessDate, formatGrams, formatPaiseShort } from "@/lib/format";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  await requireAdmin();

  const [summary, revenueDaily, productPerformance] = await Promise.all([
    getAdminSummary(),
    listRevenueDaily(30),
    listProductPerformance(),
  ]);

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Revenue, product performance, inventory wastage and profitability — all from real recorded orders and stock movements, excluding cancelled orders."
      />

      <section
        aria-label="All-time totals"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          label="Total revenue"
          value={formatPaiseShort(summary.revenue_paise ?? 0)}
          hint={`${summary.order_count ?? 0} confirmed orders`}
        />
        <StatTile
          label="Gross profit"
          value={formatPaiseShort(summary.gross_profit_paise ?? 0)}
          hint="Revenue minus real FIFO-batch cost of goods sold"
        />
        <StatTile
          label="Wastage cost"
          value={formatPaiseShort(summary.wastage_cost_paise ?? 0)}
          hint="Procurement cost of everything written off"
        />
        <StatTile
          label="Orders (last 30 days)"
          value={revenueDaily.reduce((sum, row) => sum + row.order_count, 0)}
          hint={`${formatPaiseShort(
            revenueDaily.reduce((sum, row) => sum + row.revenue_paise, 0),
          )} revenue`}
        />
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Revenue by day</CardTitle>
            <CardDescription>Last 30 days with at least one confirmed order.</CardDescription>
          </div>
        </CardHeader>

        {revenueDaily.length > 0 ? (
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>Date</TH>
                  <THNum>Orders</THNum>
                  <THNum>Subtotal</THNum>
                  <THNum>Delivery</THNum>
                  <THNum>Discount</THNum>
                  <THNum>Revenue</THNum>
                </TR>
              </THead>
              <TBody>
                {revenueDaily.map((row) => (
                  <TR key={row.business_date}>
                    <TD className="whitespace-nowrap">
                      {formatBusinessDate(row.business_date)}
                    </TD>
                    <TDNum>{row.order_count}</TDNum>
                    <TDNum className="text-text-muted">
                      {formatPaiseShort(row.subtotal_paise)}
                    </TDNum>
                    <TDNum className="text-text-muted">
                      {formatPaiseShort(row.delivery_fee_paise)}
                    </TDNum>
                    <TDNum className="text-text-muted">
                      {row.discount_paise > 0 ? `−${formatPaiseShort(row.discount_paise)}` : "—"}
                    </TDNum>
                    <TDNum className="font-medium">{formatPaiseShort(row.revenue_paise)}</TDNum>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        ) : (
          <EmptyState title="No confirmed orders yet" />
        )}
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Product performance</CardTitle>
            <CardDescription>
              Quantity sold, revenue, real cost of goods sold, gross profit and wastage —
              every product with at least one sale or write-off.
            </CardDescription>
          </div>
        </CardHeader>

        {productPerformance.length > 0 ? (
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>Product</TH>
                  <TH>Category</TH>
                  <THNum>Qty sold</THNum>
                  <THNum>Revenue</THNum>
                  <THNum>COGS</THNum>
                  <THNum>Gross profit</THNum>
                  <THNum>Wasted</THNum>
                  <THNum>Wastage cost</THNum>
                </TR>
              </THead>
              <TBody>
                {productPerformance.map((row) => (
                  <TR key={row.product_id}>
                    <TD className="font-medium">
                      {row.name_en}
                      {row.is_combo && (
                        <span className="ml-2 text-xs font-normal text-text-faint">Combo</span>
                      )}
                    </TD>
                    <TD className="text-text-muted">{row.category_name ?? "—"}</TD>
                    <TDNum>{row.qty_sold}</TDNum>
                    <TDNum>{formatPaiseShort(row.revenue_paise)}</TDNum>
                    <TDNum className="text-text-muted">{formatPaiseShort(row.cogs_paise)}</TDNum>
                    <TDNum
                      className={row.gross_profit_paise >= 0 ? "text-success" : "text-danger"}
                    >
                      {formatPaiseShort(row.gross_profit_paise)}
                    </TDNum>
                    <TDNum className="text-text-muted">{formatGrams(row.wasted_g)}</TDNum>
                    <TDNum className="text-text-muted">
                      {row.wastage_cost_paise > 0 ? formatPaiseShort(row.wastage_cost_paise) : "—"}
                    </TDNum>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        ) : (
          <EmptyState
            title="No sales or wastage recorded yet"
            description="This fills in once orders are confirmed and stock movements are recorded."
          />
        )}
      </Card>
    </>
  );
}
