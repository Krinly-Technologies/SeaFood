"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { toFormState, type FormState } from "@/lib/validation/common";
import {
  closureSchema,
  riderAvailabilitySchema,
  riderInputSchema,
  slotBlockSchema,
  slotCapacitySchema,
  slotTemplateInputSchema,
  storeHoursSchema,
  storeProfileSchema,
  zoneInputSchema,
} from "@/lib/validation/delivery";
import { databaseErrorToFormState, formObject } from "./helpers";

function revalidateDelivery() {
  revalidatePath("/admin/delivery");
  revalidatePath("/admin");
}

export async function saveZone(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = zoneInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const input = parsed.data;
  const supabase = await createClient();

  // Geometry is built inside Postgres — see admin_upsert_delivery_zone.
  const { error } = await supabase.rpc("admin_upsert_delivery_zone", {
    p_id: input.id ?? undefined,
    p_name: input.name,
    p_description: input.description ?? undefined,
    p_center_lat: input.shape === "radius" ? input.center_lat : undefined,
    p_center_lng: input.shape === "radius" ? input.center_lng : undefined,
    p_radius_m: input.shape === "radius" ? input.radius_m : undefined,
    p_boundary_geojson: input.shape === "polygon" ? input.boundary_geojson : undefined,
    p_delivery_fee_paise: input.delivery_fee_paise,
    p_min_order_paise: input.min_order_paise,
    p_max_orders_per_slot: input.max_orders_per_slot ?? undefined,
    p_sort_order: input.sort_order,
    p_is_active: input.is_active,
  });

  if (error) return databaseErrorToFormState(error, "saveZone");

  revalidateDelivery();
  return { ok: true, message: input.id ? "Zone updated." : "Zone created." };
}

export async function saveSlotTemplate(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = slotTemplateInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { id, ...values } = parsed.data;
  const supabase = await createClient();

  const { error } = id
    ? await supabase.from("delivery_slot_templates").update(values).eq("id", id)
    : await supabase.from("delivery_slot_templates").insert(values);

  if (error) return databaseErrorToFormState(error, "saveSlotTemplate");

  revalidateDelivery();
  return {
    ok: true,
    message: id
      ? "Template updated. Slots already generated keep their original rules."
      : "Template created. Slots are generated as customers browse.",
  };
}

export async function setSlotCapacity(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = slotCapacitySchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  // Refuses to drop capacity below what is already reserved or booked.
  const { error } = await supabase.rpc("set_slot_capacity", {
    p_slot_id: parsed.data.slot_id,
    p_capacity: parsed.data.capacity,
  });

  if (error) return databaseErrorToFormState(error, "setSlotCapacity");

  revalidateDelivery();
  return { ok: true, message: "Slot capacity updated." };
}

export async function setSlotBlocked(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = slotBlockSchema.safeParse({
    slot_id: formData.get("slot_id"),
    blocked: formData.get("blocked") === "true",
    reason: formData.get("reason"),
  });

  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.rpc("set_slot_blocked", {
    p_slot_id: parsed.data.slot_id,
    p_blocked: parsed.data.blocked,
    p_reason: parsed.data.reason ?? undefined,
  });

  if (error) return databaseErrorToFormState(error, "setSlotBlocked");

  revalidateDelivery();
  return {
    ok: true,
    message: parsed.data.blocked
      ? "Slot blocked. Orders already booked in it are unaffected — handle those directly."
      : "Slot reopened.",
  };
}

export async function saveRider(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = riderInputSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const input = parsed.data;
  const supabase = await createClient();

  // Also assigns the delivery role and mirrors activation onto the account.
  const { error } = await supabase.rpc("admin_upsert_rider", {
    p_profile_id: input.profile_id,
    p_code: input.code,
    p_vehicle_number: input.vehicle_number ?? undefined,
    p_slot_order_capacity: input.slot_order_capacity,
    p_is_active: input.is_active,
  });

  if (error) return databaseErrorToFormState(error, "saveRider");

  revalidateDelivery();
  return { ok: true, message: "Rider saved." };
}

export async function setRiderAvailability(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = riderAvailabilitySchema.safeParse({
    rider_profile_id: formData.get("rider_profile_id"),
    available_date: formData.get("available_date"),
    is_available: formData.get("is_available") === "true",
    slot_order_capacity: formData.get("slot_order_capacity") || undefined,
  });

  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from("rider_availability")
    .upsert(parsed.data, { onConflict: "rider_profile_id,available_date" });

  if (error) return databaseErrorToFormState(error, "setRiderAvailability");

  revalidateDelivery();
  return {
    ok: true,
    message: "Roster updated. Slot capacity for that date now reflects it.",
  };
}

export async function saveClosure(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = closureSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from("store_closures")
    .upsert(parsed.data, { onConflict: "closure_date" });

  if (error) return databaseErrorToFormState(error, "saveClosure");

  revalidateDelivery();
  return { ok: true, message: "Closure added. Slots on that date stop being offered." };
}

export async function removeClosure(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const date = formData.get("closure_date");
  if (typeof date !== "string") return { ok: false, message: "Missing the date." };

  const supabase = await createClient();
  const { error } = await supabase.from("store_closures").delete().eq("closure_date", date);

  if (error) return databaseErrorToFormState(error, "removeClosure");

  revalidateDelivery();
  return { ok: true, message: "Closure removed." };
}

export async function saveStoreProfile(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = storeProfileSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const input = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.rpc("admin_update_store_profile", {
    p_name: input.name,
    p_address_line: input.address_line ?? undefined,
    p_city: input.city,
    p_pincode: input.pincode ?? undefined,
    p_contact_phone: input.contact_phone ?? undefined,
    p_latitude: input.latitude ?? undefined,
    p_longitude: input.longitude ?? undefined,
    p_prep_lead_minutes: input.prep_lead_minutes,
    p_prep_capacity_per_slot: input.prep_capacity_per_slot,
  });

  if (error) return databaseErrorToFormState(error, "saveStoreProfile");

  revalidatePath("/admin/settings");
  revalidateDelivery();
  return { ok: true, message: "Store settings saved." };
}

export async function saveStoreHours(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = storeHoursSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  const { day_of_week, is_closed, open_time, close_time } = parsed.data;

  if (!is_closed && (!open_time || !close_time)) {
    return { ok: false, message: "Set both opening and closing times, or mark the day closed." };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("store_hours").upsert(
    {
      day_of_week,
      is_closed,
      open_time: is_closed ? null : open_time,
      close_time: is_closed ? null : close_time,
    },
    { onConflict: "day_of_week" },
  );

  if (error) return databaseErrorToFormState(error, "saveStoreHours");

  revalidatePath("/admin/settings");
  revalidateDelivery();
  return { ok: true, message: "Opening hours saved." };
}
