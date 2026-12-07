"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { rupeeAmount } from "@/lib/validation/common";
import { optionalText, toFormState, type FormState } from "@/lib/validation/common";
import { databaseErrorToFormState, formObject } from "./helpers";

const couponSchema = z.object({
  id: z.uuid().nullish(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{3,20}$/, { error: "3-20 uppercase letters/numbers, no spaces" }),
  description: optionalText(200),
  discount_type: z.enum(["percent", "fixed"]),
  // Percent is a whole number 1-100; fixed is rupees, converted to paise below.
  percent_value: z.coerce.number().int().min(1).max(100).nullish(),
  fixed_value: rupeeAmount(100_000).nullish(),
  max_discount_rupees: rupeeAmount(100_000).nullish(),
  min_order_rupees: rupeeAmount(100_000).default(0),
  usage_limit_total: z.coerce.number().int().positive().nullish(),
  usage_limit_per_customer: z.coerce.number().int().positive().default(1),
  valid_until: optionalText(40),
  is_active: z.coerce.boolean(),
});

export async function saveCoupon(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const raw = formObject(formData);
  const parsed = couponSchema.safeParse({
    ...raw,
    is_active: formData.get("is_active") === "true",
  });

  if (!parsed.success) return toFormState(parsed.error);
  const d = parsed.data;

  const value = d.discount_type === "percent" ? d.percent_value : d.fixed_value;
  if (!value || value <= 0) {
    return { ok: false, message: "Enter a discount value." };
  }

  const supabase = await createClient();

  const row = {
    code: d.code,
    description: d.description ?? null,
    discount_type: d.discount_type,
    value,
    max_discount_paise: d.discount_type === "percent" ? d.max_discount_rupees ?? null : null,
    min_order_paise: d.min_order_rupees,
    usage_limit_total: d.usage_limit_total ?? null,
    usage_limit_per_customer: d.usage_limit_per_customer,
    valid_until: d.valid_until ? new Date(d.valid_until).toISOString() : null,
    is_active: d.is_active,
  };

  const { error } = d.id
    ? await supabase.from("coupons").update(row).eq("id", d.id)
    : await supabase.from("coupons").insert(row);

  if (error) return databaseErrorToFormState(error, "saveCoupon");

  revalidatePath("/admin/coupons");
  return { ok: true, message: d.id ? "Coupon updated." : "Coupon created." };
}

export async function toggleCouponActive(_state: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const id = formData.get("id");
  const isActive = formData.get("is_active") === "true";
  if (typeof id !== "string") return { ok: false, message: "Coupon not found." };

  const supabase = await createClient();
  const { error } = await supabase.from("coupons").update({ is_active: isActive }).eq("id", id);

  if (error) return databaseErrorToFormState(error, "toggleCouponActive");

  revalidatePath("/admin/coupons");
  return { ok: true, message: isActive ? "Coupon enabled." : "Coupon disabled." };
}
