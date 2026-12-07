"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { toFormState, type FormState } from "@/lib/validation/common";
import { databaseErrorToFormState, formObject } from "./helpers";

const setAccountActiveSchema = z.object({
  profile_id: z.uuid(),
  is_active: z.coerce.boolean(),
});

/**
 * Activates or deactivates an account.
 *
 * Deactivation is immediate everywhere: getSessionUser() reads is_active from the
 * table on every request, so an existing session stops working without waiting
 * for its JWT to expire.
 */
export async function setAccountActive(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await requireAdmin();

  const parsed = setAccountActiveSchema.safeParse({
    profile_id: formData.get("profile_id"),
    is_active: formData.get("is_active") === "true",
  });

  if (!parsed.success) return toFormState(parsed.error);

  // Locking yourself out is the one mistake there is no in-app recovery from.
  if (parsed.data.profile_id === admin.id && !parsed.data.is_active) {
    return { ok: false, message: "You cannot deactivate your own account." };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("profiles")
    .update({ is_active: parsed.data.is_active })
    .eq("id", parsed.data.profile_id);

  if (error) return databaseErrorToFormState(error, "setAccountActive");

  revalidatePath("/admin/settings");
  revalidatePath("/admin/delivery");

  return {
    ok: true,
    message: parsed.data.is_active ? "Account reactivated." : "Account deactivated.",
  };
}

const settingSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(_[a-z0-9]+)*$/, { error: "Lowercase with underscores" }),
  value: z.string().trim().min(1, { error: "Enter a value" }),
});

export async function saveBusinessSetting(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();

  const parsed = settingSchema.safeParse(formObject(formData));
  if (!parsed.success) return toFormState(parsed.error);

  // Values are stored as jsonb. Accept raw JSON if it parses; otherwise treat the
  // input as a JSON string, so an admin can type `Asia/Kolkata` rather than
  // `"Asia/Kolkata"`.
  let value: unknown;
  try {
    value = JSON.parse(parsed.data.value);
  } catch {
    value = parsed.data.value;
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("business_settings")
    .update({ value: value as never })
    .eq("key", parsed.data.key);

  if (error) return databaseErrorToFormState(error, "saveBusinessSetting");

  revalidatePath("/admin/settings");
  return { ok: true, message: "Setting saved." };
}
