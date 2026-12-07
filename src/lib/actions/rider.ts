"use server";

import { revalidatePath } from "next/cache";

import { requireRole } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/validation/common";
import { databaseErrorToFormState } from "./helpers";

function str(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function riderStartDeliveryAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireRole("delivery");
  const orderId = str(formData, "order_id");
  if (!orderId) return { ok: false, message: "Order not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_start_delivery", { p_order_id: orderId });

  if (error) return databaseErrorToFormState(error, "riderStartDeliveryAction");

  revalidatePath("/rider");
  revalidatePath(`/rider/deliveries/${orderId}`);
  return { ok: true, message: "Marked out for delivery." };
}

export async function riderConfirmDeliveryAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireRole("delivery");
  const orderId = str(formData, "order_id");
  const pin = str(formData, "pin");
  const cashRaw = str(formData, "cash_collected_rupees");
  if (!orderId) return { ok: false, message: "Order not found." };
  if (!pin || pin.length !== 6) return { ok: false, message: "Enter the 6-digit delivery PIN." };

  const cashPaise = cashRaw ? Math.round(Number(cashRaw) * 100) : null;
  if (cashRaw && (!Number.isFinite(cashPaise) || (cashPaise ?? -1) < 0)) {
    return { ok: false, message: "Enter a valid cash amount." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rider_confirm_delivery", {
    p_order_id: orderId,
    p_pin: pin,
    p_cash_collected_paise: cashPaise ?? undefined,
  });

  if (error) return databaseErrorToFormState(error, "riderConfirmDeliveryAction");

  revalidatePath("/rider");
  revalidatePath(`/rider/deliveries/${orderId}`);

  const result = data as { success: boolean; reason?: string };
  if (!result.success) {
    return {
      ok: false,
      message: result.reason === "invalid_pin" ? "Incorrect PIN — try again." : "Could not confirm delivery.",
    };
  }
  return { ok: true, message: "Delivery confirmed." };
}

export async function riderReportFailedDeliveryAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireRole("delivery");
  const orderId = str(formData, "order_id");
  const reason = str(formData, "reason");
  if (!orderId) return { ok: false, message: "Order not found." };
  if (!reason) return { ok: false, message: "Describe what happened." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_report_failed_delivery", {
    p_order_id: orderId,
    p_reason: reason,
  });

  if (error) return databaseErrorToFormState(error, "riderReportFailedDeliveryAction");

  revalidatePath("/rider");
  revalidatePath(`/rider/deliveries/${orderId}`);
  return { ok: true, message: "Reported — an admin will reschedule or follow up." };
}

export async function riderSetAvailabilityAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireRole("delivery");
  const date = str(formData, "date");
  const isAvailable = formData.get("is_available") === "on";
  const capacityRaw = str(formData, "slot_order_capacity");
  if (!date) return { ok: false, message: "Choose a date." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_set_availability", {
    p_date: date,
    p_is_available: isAvailable,
    p_slot_order_capacity: capacityRaw ? Number(capacityRaw) : undefined,
  });

  if (error) return databaseErrorToFormState(error, "riderSetAvailabilityAction");

  revalidatePath("/rider/availability");
  return { ok: true, message: "Availability updated." };
}
