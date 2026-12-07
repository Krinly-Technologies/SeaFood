import "server-only";

import { createClient } from "@/lib/supabase/server";
import { businessToday } from "@/lib/format";

/** Everything assigned to the signed-in rider for today, ordered as a route. */
export async function listMyDeliveriesToday(riderProfileId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("orders")
    .select(
      `id, order_number, status, recipient_name, recipient_phone,
       address_line1, address_line2, landmark, pincode,
       total_paise, cod_collected_paise, delivery_sequence, slot_start_time, slot_end_time`,
    )
    .eq("rider_profile_id", riderProfileId)
    .eq("slot_date", businessToday())
    .in("status", ["ready_for_dispatch", "dispatched"])
    .order("delivery_sequence", { ascending: true, nullsFirst: false });

  if (error) throw new Error(`Could not load your deliveries: ${error.message}`);
  return data;
}

export async function getMyDelivery(riderProfileId: string, orderId: string) {
  const supabase = await createClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select(
      `id, order_number, status, recipient_name, recipient_phone,
       address_line1, address_line2, landmark, city, pincode,
       total_paise, cod_collected_paise, slot_start_time, slot_end_time`,
    )
    .eq("id", orderId)
    .eq("rider_profile_id", riderProfileId)
    .maybeSingle();

  if (error) throw new Error(`Could not load this delivery: ${error.message}`);
  if (!order) return null;

  const { data: items } = await supabase
    .from("order_items")
    .select("id, product_name_en, variant_label, cutting_name, quantity")
    .eq("order_id", orderId)
    .order("created_at");

  return { order, items: items ?? [] };
}

export async function getMyRiderRecord(riderProfileId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("delivery_personnel")
    .select("code, vehicle_number, slot_order_capacity, is_active")
    .eq("profile_id", riderProfileId)
    .maybeSingle();

  if (error) throw new Error(`Could not load your rider record: ${error.message}`);
  return data;
}

export async function getMyCashBalance(riderProfileId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("v_rider_cash_balance")
    .select("uncollected_cash_paise, pending_collection_paise, unsettled_order_count")
    .eq("rider_profile_id", riderProfileId)
    .maybeSingle();

  if (error) throw new Error(`Could not load your cash balance: ${error.message}`);
  return data;
}

export type MyDeliverySummary = Awaited<ReturnType<typeof listMyDeliveriesToday>>[number];
export type MyDeliveryDetail = NonNullable<Awaited<ReturnType<typeof getMyDelivery>>>;
