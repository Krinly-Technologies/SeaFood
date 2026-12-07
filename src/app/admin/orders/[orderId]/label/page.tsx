import type { Metadata } from "next";
import { notFound } from "next/navigation";

import PackingChecklist from "@/components/admin/PackingChecklist";
import { requireAdmin } from "@/lib/auth/dal";
import { formatBusinessDate, formatSlotWindow } from "@/lib/format";
import { getAdminOrder } from "@/lib/services/orders";

export const metadata: Metadata = { title: "Packing label" };

export default async function AdminOrderLabelPage({
  params,
}: PageProps<"/admin/orders/[orderId]/label">) {
  await requireAdmin();
  const { orderId } = await params;

  const result = await getAdminOrder(orderId);
  if (!result) notFound();
  const { order, items } = result;

  return (
    <div className="mx-auto max-w-md space-y-4 print:max-w-full">
      <div className="rounded-xl border border-ink p-5 text-sm">
        <h1 className="font-display text-lg font-medium text-ink">{order.order_number}</h1>
        <p className="mt-1 font-medium text-text-strong">{order.recipient_name}</p>
        <p className="text-text-muted">{order.recipient_phone}</p>
        <p className="text-text-muted">
          {order.address_line1}
          {order.address_line2 ? `, ${order.address_line2}` : ""}
          {order.landmark ? ` (${order.landmark})` : ""}, {order.pincode}
        </p>
        {order.slot_date && (
          <p className="mt-2 font-medium text-ink">
            {formatBusinessDate(order.slot_date)} ·{" "}
            {formatSlotWindow(order.slot_start_time!, order.slot_end_time!)}
          </p>
        )}
      </div>

      <PackingChecklist
        orderId={order.id}
        initialChecklist={(order.packing_checklist as Record<string, boolean>) ?? {}}
        items={items.map((item) => ({
          id: item.id,
          label: `${item.quantity}× ${item.product_name_en} (${item.variant_label}${
            item.cutting_name ? `, ${item.cutting_name}` : ""
          })`,
        }))}
      />
    </div>
  );
}
