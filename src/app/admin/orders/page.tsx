import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";

import OrderRealtimeInbox from "@/components/admin/OrderRealtimeInbox";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/surfaces";
import { Table, TBody, TD, TDNum, TH, THNum, THead, TR, TableWrap } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/dal";
import { formatBusinessDate, formatPaise, formatSlotWindow, formatTimestamp } from "@/lib/format";
import { listAdminOrders } from "@/lib/services/orders";
import type { Database } from "@/lib/supabase/database.types";

export const metadata: Metadata = { title: "Orders" };

type OrderStatus = Database["public"]["Enums"]["order_status"];

const STATUS_TONE: Record<OrderStatus, "success" | "danger" | "accent" | "warning" | "neutral"> = {
  delivered: "success",
  cancelled: "danger",
  dispatched: "accent",
  ready_for_dispatch: "accent",
  preparing: "warning",
  confirmed: "accent",
  pending_payment: "neutral",
};

const STATUS_FILTERS: { value: OrderStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "confirmed", label: "Confirmed" },
  { value: "preparing", label: "Preparing" },
  { value: "ready_for_dispatch", label: "Ready" },
  { value: "dispatched", label: "Dispatched" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const params = await searchParams;
  const status = typeof params.status === "string" ? (params.status as OrderStatus) : undefined;
  const search = typeof params.q === "string" ? params.q : undefined;

  const orders = await listAdminOrders({ status, search });

  return (
    <div className="space-y-6">
      <PageHeader title="Orders" description="Every online order, newest first." actions={<OrderRealtimeInbox />} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {STATUS_FILTERS.map((filter) => (
            <Link
              key={filter.value}
              href={filter.value ? `/admin/orders?status=${filter.value}` : "/admin/orders"}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                (status ?? "") === filter.value
                  ? "bg-ink text-ivory"
                  : "bg-surface-sunken text-text-muted hover:text-text-strong"
              }`}
            >
              {filter.label}
            </Link>
          ))}
        </div>
        <form action="/admin/orders" className="flex items-center gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-faint" />
            <input
              name="q"
              defaultValue={search}
              placeholder="Order #, name or phone"
              className="h-9 w-56 rounded-lg border border-line-strong bg-surface pl-8 pr-3 text-sm focus:border-ink focus:outline-none"
            />
          </div>
        </form>
      </div>

      {orders.length === 0 ? (
        <Card>
          <EmptyState title="No orders match" description="Try a different filter or search term." />
        </Card>
      ) : (
        <>
          {/* Narrow viewports: a card list, not a horizontally-scrolling table. */}
          <div className="space-y-2 sm:hidden">
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/admin/orders/${order.id}`}
                className="block rounded-xl border border-line bg-surface p-3 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{order.order_number}</p>
                    <p className="text-text-strong">{order.recipient_name}</p>
                    <p className="text-xs text-text-faint">{order.recipient_phone}</p>
                  </div>
                  <span className="numeric shrink-0 text-right font-medium text-text-strong">
                    {formatPaise(order.total_paise)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Badge tone={STATUS_TONE[order.status]}>{order.status.replace(/_/g, " ")}</Badge>
                  <span className="text-xs text-text-faint">
                    {order.slot_date
                      ? `${formatBusinessDate(order.slot_date)} · ${formatSlotWindow(
                          order.slot_start_time!,
                          order.slot_end_time!,
                        )}`
                      : "—"}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Wider viewports: the dense table. */}
          <Card className="hidden sm:block">
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>Order</TH>
                    <TH>Customer</TH>
                    <TH>Delivery</TH>
                    <TH>Items</TH>
                    <TH>Status</TH>
                    <THNum>Total</THNum>
                  </TR>
                </THead>
                <TBody>
                  {orders.map((order) => (
                    <TR key={order.id}>
                      <TD>
                        <Link href={`/admin/orders/${order.id}`} className="font-medium text-ink underline">
                          {order.order_number}
                        </Link>
                        <p className="text-xs text-text-faint">{formatTimestamp(order.placed_at)}</p>
                      </TD>
                      <TD>
                        {order.recipient_name}
                        <p className="text-xs text-text-faint">{order.recipient_phone}</p>
                      </TD>
                      <TD className="text-text-muted">
                        {order.slot_date
                          ? `${formatBusinessDate(order.slot_date)} · ${formatSlotWindow(
                              order.slot_start_time!,
                              order.slot_end_time!,
                            )}`
                          : "—"}
                        {order.zone_name && <p className="text-xs text-text-faint">{order.zone_name}</p>}
                      </TD>
                      <TD className="numeric">{order.item_count}</TD>
                      <TD>
                        <Badge tone={STATUS_TONE[order.status]}>{order.status.replace(/_/g, " ")}</Badge>
                        {order.payment_status === "unpaid" && (
                          <p className="text-xs text-text-faint">COD pending</p>
                        )}
                      </TD>
                      <TDNum>{formatPaise(order.total_paise)}</TDNum>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </Card>
        </>
      )}
    </div>
  );
}
