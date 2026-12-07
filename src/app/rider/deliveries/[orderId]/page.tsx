import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, Phone } from "lucide-react";

import DeliveryActions from "@/components/rider/DeliveryActions";
import { Badge, Card, CardBody, CardHeader, CardTitle, PageHeader } from "@/components/ui/surfaces";
import { requireRole } from "@/lib/auth/dal";
import { formatPaise, formatSlotWindow } from "@/lib/format";
import { getMyDelivery } from "@/lib/services/rider";

export const metadata: Metadata = { title: "Delivery", robots: { index: false, follow: false } };

export default async function RiderDeliveryPage({
  params,
}: PageProps<"/rider/deliveries/[orderId]">) {
  const user = await requireRole("delivery");
  const { orderId } = await params;

  const result = await getMyDelivery(user.id, orderId);
  if (!result) notFound();
  const { order, items } = result;

  const address = [order.address_line1, order.address_line2, order.landmark, order.city, order.pincode]
    .filter(Boolean)
    .join(", ");
  const navigateHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

  return (
    <div className="space-y-4">
      <Link href="/rider" className="inline-flex items-center gap-1 text-sm text-text-muted">
        <ArrowLeft className="size-4" /> Today
      </Link>

      <PageHeader
        title={order.recipient_name}
        description={
          order.slot_start_time && order.slot_end_time
            ? formatSlotWindow(order.slot_start_time, order.slot_end_time)
            : undefined
        }
      />

      <Card>
        <CardBody className="space-y-3 text-sm">
          <Badge tone={order.status === "dispatched" ? "warning" : "accent"}>
            {order.status === "dispatched" ? "Out for delivery" : "Ready to go"}
          </Badge>
          <p className="text-text-strong">{address}</p>

          <div className="flex gap-2">
            <a
              href={`tel:${order.recipient_phone}`}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface py-2.5 text-sm font-medium text-ink"
            >
              <Phone className="size-4" /> Call
            </a>
            <a
              href={navigateHref}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink py-2.5 text-sm font-medium text-ivory"
            >
              <MapPin className="size-4" /> Navigate
            </a>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {items.map((item) => (
            <p key={item.id} className="text-text-strong">
              {item.quantity} × {item.product_name_en} ({item.variant_label}
              {item.cutting_name ? `, ${item.cutting_name}` : ""})
            </p>
          ))}
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold text-text-strong">
            <span>Collect (COD)</span>
            <span>{formatPaise(order.total_paise)}</span>
          </div>
        </CardBody>
      </Card>

      <DeliveryActions
        orderId={order.id}
        status={order.status}
        totalPaise={order.total_paise}
      />
    </div>
  );
}
