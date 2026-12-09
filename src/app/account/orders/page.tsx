import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/surfaces";
import {
  Table,
  TBody,
  TD,
  TDNum,
  TH,
  THNum,
  THead,
  TR,
  TableWrap,
} from "@/components/ui/table";
import { requireUser } from "@/lib/auth/dal";
import {
  formatBusinessDate,
  formatPaise,
  formatSlotWindow,
  formatTimestamp,
} from "@/lib/format";
import { listMyOrders } from "@/lib/services/orders";
import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ReorderButton from "@/components/storefront/ReorderButton";
import ShopNav from "@/components/storefront/ShopNav";

export const metadata: Metadata = {
  title: "Your orders",
  robots: { index: false, follow: false },
};

const STATUS_TONE: Record<
  string,
  "success" | "danger" | "accent" | "warning" | "neutral"
> = {
  delivered: "success",
  cancelled: "danger",
  dispatched: "accent",
  ready_for_dispatch: "accent",
  preparing: "warning",
  confirmed: "accent",
  pending_payment: "neutral",
};

export default async function MyOrdersPage() {
  await requireUser();
  const orders = await listMyOrders();

  return (
    <>
      <ShopNav />
      <main className="mx-auto max-w-4xl space-y-6 px-5 py-12 pb-28 lg:pb-12">
        <Link
          href="/account"
          className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink"
        >
          <ChevronLeft className="size-4" />
          Your account
        </Link>
        <PageHeader
          title="Your orders"
          description="Every order you've placed, newest first."
        />

        {orders.length === 0 ? (
          <Card>
            <EmptyState
              title="No orders yet"
              description="Browse today's catch and place your first order."
              illustration="/assets/illustrations/no-orders.webp"
              action={
                <Link
                  href="/shop"
                  className="text-sm font-medium text-ink underline"
                >
                  Go to Today&apos;s Catch
                </Link>
              }
            />
          </Card>
        ) : (
          <Card>
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>Order</TH>
                    <TH>Placed</TH>
                    <TH>Delivery</TH>
                    <TH>Status</TH>
                    <THNum>Total</THNum>
                    <TH aria-hidden />
                  </TR>
                </THead>
                <TBody>
                  {orders.map((order) => (
                    <TR key={order.id}>
                      <TD>
                        <Link
                          href={`/account/orders/${order.order_number}`}
                          className="font-medium text-ink underline"
                        >
                          {order.order_number}
                        </Link>
                      </TD>
                      <TD className="text-text-muted">
                        {formatTimestamp(order.placed_at)}
                      </TD>
                      <TD className="text-text-muted">
                        {order.slot_date
                          ? `${formatBusinessDate(order.slot_date)} · ${formatSlotWindow(
                              order.slot_start_time!,
                              order.slot_end_time!,
                            )}`
                          : "—"}
                      </TD>
                      <TD>
                        <Badge tone={STATUS_TONE[order.status] ?? "neutral"}>
                          {order.status.replace(/_/g, " ")}
                        </Badge>
                      </TD>
                      <TDNum>{formatPaise(order.total_paise)}</TDNum>
                      <TD>
                        <ReorderButton orderId={order.id} />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </Card>
        )}
      </main>
      <MobileBottomNav />
    </>
  );
}
