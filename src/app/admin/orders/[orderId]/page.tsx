import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

import { ActionForm } from "@/components/admin/ActionForm";
import {
  ForceConfirmDeliveryForm,
  ReturnUndeliverableForm,
  RescheduleOrderForm,
} from "@/components/admin/DispatchForms";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  PageHeader,
} from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/dal";
import { adminIssueDeliveryPinAction } from "@/lib/actions/dispatch";
import {
  adminAdvanceOrderStatus,
  adminCancelOrder,
} from "@/lib/actions/orders";
import {
  formatBusinessDate,
  formatPaise,
  formatSlotWindow,
  formatTimestamp,
} from "@/lib/format";
import { getAdminOrder } from "@/lib/services/orders";
import { listNearbySlots } from "@/lib/services/dispatch";

export const metadata: Metadata = { title: "Order" };

// dispatched -> delivered is intentionally absent: that step is PIN-verified
// (rider_confirm_delivery) or an audited admin exception below, never this
// generic advance button — see admin_update_order_status's Phase 3 header.
//
// "preparing" is skipped: confirmed goes straight to ready_for_dispatch in
// one click (20261211000100_skip_preparing_step.sql). The "preparing" entry
// below only covers an order already stuck there from before that change.
const NEXT_LABEL: Record<string, string> = {
  confirmed: "Mark ready for dispatch",
  preparing: "Mark ready for dispatch",
  ready_for_dispatch: "Mark dispatched",
};

export default async function AdminOrderDetailPage({
  params,
}: PageProps<"/admin/orders/[orderId]">) {
  await requireAdmin();
  const { orderId } = await params;

  const result = await getAdminOrder(orderId);
  if (!result) notFound();

  const { order, items, events } = result;
  const nextLabel = NEXT_LABEL[order.status];
  const canCancel =
    order.status !== "cancelled" &&
    order.status !== "delivered" &&
    order.status !== "dispatched";
  const nearbySlots = order.slot_date
    ? await listNearbySlots(order.slot_date)
    : [];
  const candidateSlots = nearbySlots.map((s) => ({
    slot_id: s.id,
    label: `${formatBusinessDate(s.slot_date)} · ${formatSlotWindow(s.start_time, s.end_time)}`,
  }));

  return (
    <div className="space-y-6">
      <Link
        href="/admin/orders"
        className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text-strong"
      >
        <ArrowLeft className="size-4" /> Orders
      </Link>

      <PageHeader
        title={`Order ${order.order_number}`}
        description={`Placed ${formatTimestamp(order.placed_at)} · ${order.source === "online" ? "Online" : "Manual"}`}
        actions={
          <Link
            href={`/admin/orders/${order.id}/label`}
            className="text-sm text-text-muted hover:text-text-strong"
          >
            Packing label
          </Link>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Status</CardTitle>
            <Badge
              tone={
                order.status === "cancelled"
                  ? "danger"
                  : order.status === "delivered"
                    ? "success"
                    : "accent"
              }
            >
              {order.status.replace(/_/g, " ")}
            </Badge>
          </CardHeader>
          <CardBody className="space-y-3 text-sm">
            <p className="text-text-muted">
              Payment:{" "}
              <span className="font-medium text-text-strong">
                {order.payment_status}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {nextLabel && (
                <ActionForm
                  action={adminAdvanceOrderStatus}
                  fields={{ order_id: order.id, current_status: order.status }}
                >
                  {nextLabel}
                </ActionForm>
              )}
              {canCancel && (
                <ActionForm
                  action={adminCancelOrder}
                  fields={{ order_id: order.id }}
                  variant="danger"
                  confirm="Cancel this order? Stock and delivery slot capacity will be restored."
                >
                  Cancel order
                </ActionForm>
              )}
              {(order.status === "ready_for_dispatch" ||
                order.status === "dispatched") && (
                <ActionForm
                  action={adminIssueDeliveryPinAction}
                  fields={{ order_id: order.id }}
                  variant="subtle"
                >
                  Regenerate delivery PIN
                </ActionForm>
              )}
            </div>
            {(order.status === "ready_for_dispatch" ||
              order.status === "dispatched") && (
              <p className="text-xs text-text-faint">
                The customer already sees this PIN on their own order page —
                only use &quot;Regenerate&quot; if they lost it or you need to
                read it out yourself.
              </p>
            )}
            {order.rider_profile_id && (
              <p className="text-text-muted">
                Rider:{" "}
                <span className="font-medium text-text-strong">
                  {order.delivery_personnel?.code}
                </span>
              </p>
            )}
            {order.cod_collected_paise !== null && (
              <p className="text-text-muted">
                Cash collected:{" "}
                <span className="font-medium text-text-strong">
                  {formatPaise(order.cod_collected_paise)}
                </span>
                {order.cod_collected_paise < order.total_paise && (
                  <span className="text-warning">
                    {" "}
                    ·{" "}
                    {formatPaise(
                      order.total_paise - order.cod_collected_paise,
                    )}{" "}
                    short
                  </span>
                )}
              </p>
            )}
            {order.status === "dispatched" && (
              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-xs font-medium text-text-muted">
                  Out for delivery
                </p>
                <ForceConfirmDeliveryForm
                  orderId={order.id}
                  totalPaise={order.total_paise}
                />
                <details className="text-xs">
                  <summary className="cursor-pointer text-text-muted">
                    Failed delivery?
                  </summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <RescheduleOrderForm
                      orderId={order.id}
                      candidateSlots={candidateSlots}
                    />
                    <ReturnUndeliverableForm orderId={order.id} />
                  </div>
                </details>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer & delivery</CardTitle>
          </CardHeader>
          <CardBody className="space-y-1.5 text-sm">
            <p className="font-medium text-text-strong">
              {order.recipient_name}
            </p>
            <p className="text-text-muted">{order.recipient_phone}</p>
            <p className="text-text-muted">
              {order.address_line1}
              {order.address_line2 ? `, ${order.address_line2}` : ""}
              {order.landmark ? ` (${order.landmark})` : ""}, {order.pincode}
            </p>
            {order.slot_date && (
              <p className="text-text-muted">
                {formatBusinessDate(order.slot_date)} ·{" "}
                {formatSlotWindow(order.slot_start_time!, order.slot_end_time!)}{" "}
                · {order.zone_name}
              </p>
            )}
            {order.customer_note && (
              <p className="rounded-lg bg-surface-sunken px-2.5 py-1.5 text-xs text-text-strong">
                Note: {order.customer_note}
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardBody className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span className="text-text-strong">
                {item.quantity} × {item.product_name_en} ({item.variant_label}
                {item.cutting_name ? `, ${item.cutting_name}` : ""})
              </span>
              <span className="font-medium text-text-strong">
                {formatPaise(item.line_total_paise)}
              </span>
            </div>
          ))}
          <div className="space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between text-text-muted">
              <span>Subtotal</span>
              <span>{formatPaise(order.subtotal_paise)}</span>
            </div>
            <div className="flex justify-between text-text-muted">
              <span>Delivery fee</span>
              <span>{formatPaise(order.delivery_fee_paise)}</span>
            </div>
            {order.discount_paise > 0 && (
              <div className="flex justify-between text-success">
                <span>
                  Coupon {order.coupon_code ? `(${order.coupon_code})` : ""}
                </span>
                <span>−{formatPaise(order.discount_paise)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-line pt-1 text-base font-semibold text-text-strong">
              <span>Total (COD)</span>
              <span>{formatPaise(order.total_paise)}</span>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Event log</CardTitle>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {events.map((event, i) => (
            <div key={i} className="flex justify-between text-text-muted">
              <span>
                {event.event_type.replace(/_/g, " ")}
                {event.from_status && event.to_status
                  ? ` (${event.from_status} → ${event.to_status})`
                  : ""}
              </span>
              <span>{formatTimestamp(event.created_at)}</span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
