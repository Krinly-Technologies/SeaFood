import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function listCoupons() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("coupons")
    .select(
      `id, code, description, discount_type, value, max_discount_paise, min_order_paise,
       usage_limit_total, usage_limit_per_customer, used_count, valid_from, valid_until,
       is_active, created_at`,
    )
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Could not load coupons: ${error.message}`);
  return data;
}

export type CouponRow = Awaited<ReturnType<typeof listCoupons>>[number];
