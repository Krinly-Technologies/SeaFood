import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";

import LocationSharer from "@/components/rider/LocationSharer";
import SignOutButton from "@/components/auth/SignOutButton";
import { Badge, Card, CardBody, EmptyState, PageHeader } from "@/components/ui/surfaces";
import { requireRole } from "@/lib/auth/dal";
import { formatPaise, formatSlotWindow } from "@/lib/format";
import { listMyDeliveriesToday } from "@/lib/services/rider";

export const metadata: Metadata = {
  title: "Today",
  robots: { index: false, follow: false },
};

const STATUS_TONE = {
  ready_for_dispatch: "accent",
  dispatched: "warning",
} as const;

const STATUS_LABEL = {
  ready_for_dispatch: "Ready to go",
  dispatched: "Out for delivery",
} as const;

export default async function RiderTodayPage() {
  const user = await requireRole("delivery");
  const deliveries = await listMyDeliveriesToday(user.id);
  const activeOrder = deliveries.find((d) => d.status === "dispatched");

  return (
    <div className="space-y-4">
      <PageHeader title={`Hi, ${user.fullName?.split(" ")[0] ?? "there"}`} actions={<SignOutButton size="sm" withLabel={false} />} />

      <LocationSharer activeOrderId={activeOrder?.id ?? null} />

      {deliveries.length === 0 ? (
        <Card>
          <EmptyState
            title="Nothing assigned yet"
            description="Deliveries for today's confirmed slots will show up here once the store assigns them to you."
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {deliveries.map((order, index) => (
            <Link key={order.id} href={`/rider/deliveries/${order.id}`} className="block">
              <Card className="transition active:bg-surface-sunken">
                <CardBody className="flex items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink/10 text-xs font-semibold text-ink">
                    {order.delivery_sequence ?? index + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-sm font-medium text-text-strong">{order.recipient_name}</p>
                    <p className="truncate text-xs text-text-muted">
                      {order.address_line1}
                      {order.landmark ? ` (${order.landmark})` : ""}, {order.pincode}
                    </p>
                    <p className="text-xs text-text-faint">
                      {formatSlotWindow(order.slot_start_time!, order.slot_end_time!)} ·{" "}
                      {formatPaise(order.total_paise)} COD
                    </p>
                  </div>
                  <a
                    href={`tel:${order.recipient_phone}`}
                    onClick={(event) => event.stopPropagation()}
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-ink"
                    aria-label={`Call ${order.recipient_name}`}
                  >
                    <Phone className="size-4" />
                  </a>
                  <ChevronRight className="size-4 shrink-0 text-text-faint" aria-hidden />
                </CardBody>
                <div className="border-t border-line px-5 py-2">
                  <Badge tone={STATUS_TONE[order.status as keyof typeof STATUS_TONE]}>
                    {STATUS_LABEL[order.status as keyof typeof STATUS_LABEL]}
                  </Badge>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
