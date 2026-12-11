"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { sendPushToProfile } from "@/lib/services/push";
import type { FormState } from "@/lib/validation/common";
import { databaseErrorToFormState } from "./helpers";

// Every RPC called here is the real authorisation/correctness boundary (see
// supabase/migrations/20261204000200_functions_phase3_dispatch.sql) — these
// actions only give the admin UI a clean redirect/revalidate, same pattern as
// src/lib/actions/orders.ts.

function str(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function adminIssueDeliveryPinAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const orderId = str(formData, "order_id");
  if (!orderId) return { ok: false, message: "Order not found." };

  const supabase = await createClient();
  // issue_delivery_pin returns the plaintext, but the admin never reads it —
  // it's deliberately discarded below. The customer sees it in-app via
  // get_my_delivery_pin (20261209000500_customer_visible_delivery_pin.sql),
  // and the rider verifies it against the hash via rider_confirm_delivery.
  // No one types this value into a chat message or reads it over a call.
  const { error } = await supabase.rpc("issue_delivery_pin", {
    p_order_id: orderId,
  });

  if (error) return databaseErrorToFormState(error, "adminIssueDeliveryPinAction");

  const { data: order } = await supabase
    .from("orders")
    .select("order_number, customer_profile_id")
    .eq("id", orderId)
    .maybeSingle();

  if (order?.customer_profile_id) {
    void sendPushToProfile(order.customer_profile_id, {
      title: "New delivery PIN",
      body: `A new PIN was generated for order ${order.order_number}. Check your order page.`,
    });
  }

  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true, message: "New PIN generated and sent to the customer's order page." };
}

export async function adminAssignRiderAction(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = str(formData, "order_id");
  const riderProfileId = str(formData, "rider_profile_id");
  const slotId = str(formData, "slot_id");
  if (!orderId || !riderProfileId) return { ok: false, message: "Choose a rider." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_assign_rider", {
    p_order_id: orderId,
    p_rider_profile_id: riderProfileId,
  });

  if (error) return databaseErrorToFormState(error, "adminAssignRiderAction");

  // Best-effort — see push.ts's header. The rider's own in-app dashboard
  // (refetched on next load) is what actually drives their queue.
  void sendPushToProfile(riderProfileId, {
    title: "New delivery assigned",
    body: "Check your dashboard for today's route.",
  });

  revalidatePath("/admin/dispatch");
  if (slotId) revalidatePath(`/admin/dispatch?slot=${slotId}`);
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true, message: "Rider assigned." };
}

export async function adminRescheduleOrderAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const orderId = str(formData, "order_id");
  const newSlotId = str(formData, "new_slot_id");
  const reason = str(formData, "reason");
  if (!orderId || !newSlotId) return { ok: false, message: "Choose a target slot." };
  if (!reason) return { ok: false, message: "A reason is required to reschedule." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reschedule_order", {
    p_order_id: orderId,
    p_new_slot_id: newSlotId,
    p_reason: reason,
  });

  if (error) return databaseErrorToFormState(error, "adminRescheduleOrderAction");

  revalidatePath("/admin/dispatch");
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true, message: "Order rescheduled and returned to the dispatch queue." };
}

export async function adminReturnUndeliverableAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const orderId = str(formData, "order_id");
  const reason = str(formData, "reason");
  if (!orderId) return { ok: false, message: "Order not found." };
  if (!reason) return { ok: false, message: "A reason is required." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_return_undeliverable", {
    p_order_id: orderId,
    p_reason: reason,
  });

  if (error) return databaseErrorToFormState(error, "adminReturnUndeliverableAction");

  revalidatePath("/admin/dispatch");
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: true, message: "Order cancelled and the stock written off as unsellable." };
}

export async function adminForceConfirmDeliveryAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const orderId = str(formData, "order_id");
  const reason = str(formData, "reason");
  const cashRaw = str(formData, "cash_collected_rupees");
  if (!orderId) return { ok: false, message: "Order not found." };
  if (!reason) return { ok: false, message: "A reason is required to bypass PIN verification." };

  const cashPaise = cashRaw ? Math.round(Number(cashRaw) * 100) : null;
  if (cashRaw && (!Number.isFinite(cashPaise) || (cashPaise ?? -1) < 0)) {
    return { ok: false, message: "Enter a valid cash amount." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_force_confirm_delivery", {
    p_order_id: orderId,
    p_reason: reason,
    p_cash_collected_paise: cashPaise ?? undefined,
  });

  if (error) return databaseErrorToFormState(error, "adminForceConfirmDeliveryAction");

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/dispatch");

  const result = data as { success: boolean };
  return result.success
    ? { ok: true, message: "Delivery confirmed without a PIN — recorded as an audited exception." }
    : { ok: false, message: "Could not confirm this delivery." };
}

export async function adminUpdatePackingChecklistAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const orderId = str(formData, "order_id");
  if (!orderId) return { ok: false, message: "Order not found." };

  const checklist: Record<string, boolean> = {};
  for (const key of formData.keys()) {
    if (key.startsWith("item_")) checklist[key.slice(5)] = formData.get(key) === "on";
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_packing_checklist", {
    p_order_id: orderId,
    p_checklist: checklist,
  });

  if (error) return databaseErrorToFormState(error, "adminUpdatePackingChecklistAction");

  revalidatePath(`/admin/orders/${orderId}/label`);
  return { ok: true, message: "Checklist saved." };
}

export async function adminCreateSettlementAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const riderProfileId = str(formData, "rider_profile_id");
  if (!riderProfileId) return { ok: false, message: "Choose a rider." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_create_cod_settlement", {
    p_rider_profile_id: riderProfileId,
  });

  if (error) return databaseErrorToFormState(error, "adminCreateSettlementAction");

  revalidatePath("/admin/settlements");
  return { ok: true, message: "Settlement created." };
}

export async function adminConfirmSettlementAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const settlementId = str(formData, "settlement_id");
  const notes = str(formData, "notes");
  if (!settlementId) return { ok: false, message: "Settlement not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_confirm_cod_settlement", {
    p_settlement_id: settlementId,
    p_notes: notes ?? undefined,
  });

  if (error) return databaseErrorToFormState(error, "adminConfirmSettlementAction");

  revalidatePath("/admin/settlements");
  return { ok: true, message: "Settlement marked handed over." };
}
