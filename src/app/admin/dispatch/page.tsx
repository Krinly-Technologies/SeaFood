import type { Metadata } from "next";
import Link from "next/link";

import {
  AssignRiderForm,
  ReturnUndeliverableForm,
  RescheduleOrderForm,
} from "@/components/admin/DispatchForms";
import { Badge, Card, CardBody, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui/surfaces";
import { requireAdmin } from "@/lib/auth/dal";
import { formatBusinessDate, formatPaise, formatSlotWindow } from "@/lib/format";
import {
  consolidatePrepLines,
  listEligibleRiders,
  listNearbySlots,
  listOrdersForSlot,
  listSlotPicker,
  suggestAssignments,
} from "@/lib/services/dispatch";

export const metadata: Metadata = { title: "Dispatch" };

export default async function AdminDispatchPage({ searchParams }: PageProps<"/admin/dispatch">) {
  await requireAdmin();
  const params = await searchParams;
  const slotId = typeof params.slot === "string" ? params.slot : undefined;

  if (!slotId) {
    const slots = await listSlotPicker(14);
    const withOrders = slots.filter((s) => s.committed > 0);

    return (
      <div className="space-y-6">
        <PageHeader title="Dispatch" description="Pick a delivery slot to prepare and assign riders for." />
        <Card>
          {withOrders.length === 0 ? (
            <EmptyState title="Nothing booked yet" description="Slots with confirmed orders will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {withOrders.map((slot) => (
                <li key={slot.slot_id}>
                  <Link
                    href={`/admin/dispatch?slot=${slot.slot_id}`}
                    className="flex items-center justify-between px-5 py-3 text-sm hover:bg-surface-muted"
                  >
                    <span>
                      {formatBusinessDate(slot.slot_date)} · {formatSlotWindow(slot.start_time, slot.end_time)}
                    </span>
                    <span className="text-text-muted">{slot.committed} order(s)</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    );
  }

  const orders = await listOrdersForSlot(slotId);
  const riders = await listEligibleRiders();
  const prepLines = consolidatePrepLines(orders);

  let suggestions: Awaited<ReturnType<typeof suggestAssignments>> = [];
  try {
    suggestions = await suggestAssignments(slotId);
  } catch {
    // No orders left to suggest for, or the slot has no unassigned orders.
  }
  const suggestionByOrder = new Map(suggestions.map((s) => [s.order_id, s.suggested_rider_profile_id]));

  const unassigned = orders.filter((o) => !o.rider_profile_id && o.status !== "dispatched");
  const assigned = orders.filter((o) => o.rider_profile_id || o.status === "dispatched");

  const nearbySlots = orders[0] ? await listNearbySlots(orders[0].slot_date!) : [];
  const candidateSlots = nearbySlots
    .filter((s) => s.id !== slotId)
    .map((s) => ({
      slot_id: s.id,
      label: `${formatBusinessDate(s.slot_date)} · ${formatSlotWindow(s.start_time, s.end_time)}`,
    }));

  const riderLoad = new Map<string, number>();
  for (const order of orders) {
    if (order.rider_profile_id) {
      riderLoad.set(order.rider_profile_id, (riderLoad.get(order.rider_profile_id) ?? 0) + 1);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dispatch"
        description={`${orders.length} order(s) in this slot`}
        actions={
          <Link href="/admin/dispatch" className="text-sm text-text-muted hover:text-text-strong">
            Change slot
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Preparation queue — consolidated quantities</CardTitle>
        </CardHeader>
        <CardBody className="space-y-1.5 text-sm">
          {prepLines.length === 0 ? (
            <p className="text-text-muted">Nothing to prepare.</p>
          ) : (
            prepLines.map((line) => (
              <div key={line.label} className="flex justify-between">
                <span className="text-text-strong">{line.label}</span>
                <span className="numeric text-text-muted">
                  {line.totalQuantity}× · {(line.totalWeightG / 1000).toFixed(2)} kg
                </span>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Riders available this slot</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-wrap gap-3 text-sm">
          {riders.map((rider) => (
            <div key={rider.profile_id} className="rounded-lg bg-surface-sunken px-3 py-1.5">
              <span className="font-medium text-text-strong">{rider.code}</span>{" "}
              <span className="numeric text-text-muted">
                {riderLoad.get(rider.profile_id) ?? 0}/{rider.slot_order_capacity}
              </span>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Unassigned orders</CardTitle>
        </CardHeader>
        <CardBody className="space-y-3">
          {unassigned.length === 0 ? (
            <p className="text-sm text-text-muted">Everything in this slot is assigned.</p>
          ) : (
            unassigned.map((order) => (
              <div
                key={order.id}
                className="flex flex-col gap-2 rounded-lg border border-line p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-text-strong">
                    {order.order_number} — {order.recipient_name}
                  </p>
                  <p className="text-xs text-text-faint">
                    {order.address_line1}
                    {order.landmark ? ` (${order.landmark})` : ""}, {order.pincode}
                  </p>
                </div>
                <AssignRiderForm
                  orderId={order.id}
                  slotId={slotId}
                  riders={riders}
                  suggestedRiderProfileId={suggestionByOrder.get(order.id)}
                />
              </div>
            ))
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assigned / out for delivery</CardTitle>
        </CardHeader>
        <CardBody className="space-y-3">
          {assigned.length === 0 ? (
            <p className="text-sm text-text-muted">Nothing assigned yet.</p>
          ) : (
            assigned.map((order) => {
              const rider = riders.find((r) => r.profile_id === order.rider_profile_id);
              return (
                <div key={order.id} className="space-y-2 rounded-lg border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-text-strong">
                        {order.order_number} — {order.recipient_name}
                      </p>
                      <p className="text-xs text-text-faint">Stop #{order.delivery_sequence ?? "—"}</p>
                    </div>
                    <Badge tone={order.status === "dispatched" ? "accent" : "neutral"}>
                      {rider?.code ?? "Assigned"} · {order.status.replace(/_/g, " ")}
                    </Badge>
                    <span className="numeric text-text-muted">{formatPaise(order.total_paise)}</span>
                    {order.status === "dispatched" && order.rider_profile_id && (
                      <Link
                        href={`/admin/dispatch/track/${order.rider_profile_id}`}
                        className="text-xs text-ink underline"
                      >
                        Track
                      </Link>
                    )}
                  </div>
                  {order.status === "dispatched" && (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-text-muted">Failed delivery?</summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <RescheduleOrderForm orderId={order.id} candidateSlots={candidateSlots} />
                        <ReturnUndeliverableForm orderId={order.id} />
                      </div>
                    </details>
                  )}
                </div>
              );
            })
          )}
        </CardBody>
      </Card>
    </div>
  );
}
