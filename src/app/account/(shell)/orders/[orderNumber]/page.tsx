import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, KeyRound } from "lucide-react";
import { notFound } from "next/navigation";

import { ActionForm } from "@/components/admin/ActionForm";
import PushRegistration from "@/components/notifications/PushRegistration";
import ReorderButton from "@/components/storefront/ReorderButton";
import RiderTrackingMap from "@/components/tracking/RiderTrackingMap";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Notice,
  PageHeader,
} from "@/components/ui/surfaces";
import { requireUser } from "@/lib/auth/dal";
import { cancelMyOrder } from "@/lib/actions/orders";
import {
  formatBusinessDate,
  formatPaise,
  formatSlotWindow,
  formatTimestamp,
} from "@/lib/format";
import { getMyOrder } from "@/lib/services/orders";

export const metadata: Metadata = {
  title: "Order",
  robots: { index: false, follow: false },
};

export default async function MyOrderDetailPage({
  params,
  searchParams,
}: PageProps<"/account/orders/[orderNumber]">) {
  await requireUser();
  const { orderNumber } = await params;
  const { placed } = await searchParams;

  const result = await getMyOrder(orderNumber);
  if (!result) notFound();

  const { order, items, events, deliveryPin } = result;
  const canSelfCancel = order.status === "confirmed";
  const isCancelled = order.status === "cancelled";

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-12 pb-28 lg:pb-12">
      <Link
        href="/account/orders"
        className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink"
      >
        <ChevronLeft className="size-4" />
        Your orders
      </Link>
      <PushRegistration />
      <PageHeader
        title={`Order ${order.order_number}`}
        description={`Placed ${formatTimestamp(order.placed_at)}`}
      />

      {placed && (
        <div className="flex items-center gap-3">
          <Image
            src="/assets/illustrations/order-success.webp"
            alt=""
            width={48}
            height={48}
            className="h-10 w-10 shrink-0 object-contain"
          />
          <Notice tone="success">
            Order placed! Pay in cash when it arrives.
          </Notice>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
          <Badge
            tone={
              isCancelled
                ? "danger"
                : order.status === "delivered"
                  ? "success"
                  : "accent"
            }
          >
            {order.status.replace(/_/g, " ")}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          <p className="text-text-muted">
            Payment:{" "}
            <span className="font-medium text-text-strong">
              {order.payment_status}
            </span>
            {order.payment_status === "unpaid" && " · Cash on Delivery"}
          </p>
          {order.slot_date && (
            <p className="text-text-muted">
              Delivery window: {formatBusinessDate(order.slot_date)} ·{" "}
              {formatSlotWindow(order.slot_start_time!, order.slot_end_time!)} (
              {order.zone_name})
            </p>
          )}
          <p className="text-text-muted">
            Delivering to: {order.address_line1}
            {order.address_line2 ? `, ${order.address_line2}` : ""},{" "}
            {order.pincode}
          </p>
          {order.cancellation_reason && (
            <p className="text-danger">
              Cancelled: {order.cancellation_reason}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            {canSelfCancel && (
              <ActionForm
                action={cancelMyOrder}
                fields={{ order_id: order.id }}
                variant="danger"
                confirm="Cancel this order? Stock and your delivery slot will be released."
              >
                Cancel order
              </ActionForm>
            )}
            <ReorderButton orderId={order.id} />
          </div>
        </CardBody>
      </Card>

      {deliveryPin && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="size-5 text-ink/60" />
              <CardTitle>Your delivery PIN</CardTitle>
            </div>
          </CardHeader>
          <CardBody className="space-y-2 text-sm">
            <p className="text-3xl font-semibold tracking-[0.3em] text-text-strong">
              {deliveryPin}
            </p>
            <p className="text-text-muted">
              Give this code to your rider when they arrive — it confirms the
              delivery is really yours. Don&apos;t share it with anyone before
              then.
            </p>
          </CardBody>
        </Card>
      )}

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
              <span>Total</span>
              <span>{formatPaise(order.total_paise)}</span>
            </div>
          </div>
        </CardBody>
      </Card>

      {order.status === "dispatched" && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <Image
                src="/assets/illustrations/out-for-delivery.webp"
                alt=""
                width={56}
                height={56}
                className="h-12 w-12 shrink-0 object-contain"
              />
              <CardTitle>Out for delivery</CardTitle>
            </div>
          </CardHeader>
          <CardBody>
            {order.rider_profile_id ? (
              <RiderTrackingMap riderProfileId={order.rider_profile_id} />
            ) : (
              <p className="text-sm text-text-muted">
                Your order is on its way. Live tracking will appear here once a
                rider is assigned.
              </p>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tracking</CardTitle>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {events.map((event, i) => (
            <div key={i} className="flex justify-between text-text-muted">
              <span>{event.event_type.replace(/_/g, " ")}</span>
              <span>{formatTimestamp(event.created_at)}</span>
            </div>
          ))}
        </CardBody>
      </Card>
    </main>
  );
}
