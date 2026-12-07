"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin, requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { sendPushToProfile } from "@/lib/services/push";
import type { FormState } from "@/lib/validation/common";
import { databaseErrorToFormState } from "./helpers";

// cancel_order() is the authorisation boundary (it checks ownership/admin and
// the order's stage itself) — these actions exist to give the UI a clean
// redirect/revalidate, not to re-implement the rule.

export async function cancelMyOrder(_state: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/login");
  const orderId = formData.get("order_id");
  if (typeof orderId !== "string") return { ok: false, message: "Order not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", {
    p_order_id: orderId,
    p_reason: "Cancelled by customer",
  });

  if (error) return databaseErrorToFormState(error, "cancelMyOrder");

  revalidatePath("/account/orders");
  revalidatePath(`/account/orders/${orderId}`);
  return { ok: true, message: "Order cancelled." };
}

export async function adminCancelOrder(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = formData.get("order_id");
  const reason = formData.get("reason");
  if (typeof orderId !== "string") return { ok: false, message: "Order not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", {
    p_order_id: orderId,
    p_reason: typeof reason === "string" && reason.trim() ? reason.trim() : "Cancelled by admin",
  });

  if (error) return databaseErrorToFormState(error, "adminCancelOrder");

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true, message: "Order cancelled and stock restored." };
}

// dispatched -> delivered is deliberately absent here: Phase 3 closes that
// direct admin bypass. Completing a delivery now requires PIN verification
// (rider_confirm_delivery) or the audited admin exception
// (admin_force_confirm_delivery, wired up in src/lib/actions/dispatch.ts).
const NEXT_STATUS: Record<string, string> = {
  confirmed: "preparing",
  preparing: "ready_for_dispatch",
  ready_for_dispatch: "dispatched",
};

export async function adminAdvanceOrderStatus(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const orderId = formData.get("order_id");
  const currentStatus = formData.get("current_status");

  if (typeof orderId !== "string" || typeof currentStatus !== "string") {
    return { ok: false, message: "Order not found." };
  }

  const nextStatus = NEXT_STATUS[currentStatus];
  if (!nextStatus) return { ok: false, message: "This order has no further status to move to." };

  const supabase = await createClient();
  const { data: order, error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: orderId,
    p_status: nextStatus as never,
  });

  if (error) return databaseErrorToFormState(error, "adminAdvanceOrderStatus");

  if (nextStatus === "dispatched" && order?.customer_profile_id) {
    // Best-effort — see push.ts's header. In-app Realtime is what the
    // customer's order page actually relies on; this is additive.
    void sendPushToProfile(order.customer_profile_id, {
      title: "Out for delivery",
      body: `Order ${order.order_number} is on its way.`,
    });
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true, message: `Order moved to ${nextStatus.replace(/_/g, " ")}.` };
}
