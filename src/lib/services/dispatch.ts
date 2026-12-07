import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Orders in a slot that are ready for the prep/dispatch board: everything
 * from "preparing" through "dispatched" so the admin can see the whole
 * funnel for one delivery window in one place.
 */
export async function listOrdersForSlot(slotId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("orders")
    .select(
      `id, order_number, status, recipient_name, recipient_phone,
       address_line1, address_line2, landmark, pincode, slot_date,
       rider_profile_id, rider_assigned_at, delivery_sequence, packing_checklist,
       total_paise,
       order_items ( id, product_name_en, variant_label, cutting_name, pack_weight_g, quantity )`,
    )
    .eq("slot_id", slotId)
    .in("status", ["preparing", "ready_for_dispatch", "dispatched"])
    .order("delivery_sequence", { ascending: true, nullsFirst: false })
    .order("placed_at");

  if (error) throw new Error(`Could not load orders for this slot: ${error.message}`);
  return data;
}

/** Consolidated prep quantities: how much of each cut/product this slot needs in total. */
export function consolidatePrepLines(orders: Awaited<ReturnType<typeof listOrdersForSlot>>) {
  const lines = new Map<string, { label: string; totalWeightG: number; totalQuantity: number }>();

  for (const order of orders) {
    for (const item of order.order_items) {
      const key = `${item.product_name_en}__${item.variant_label}__${item.cutting_name ?? ""}`;
      const existing = lines.get(key);
      const weight = item.pack_weight_g * item.quantity;
      if (existing) {
        existing.totalWeightG += weight;
        existing.totalQuantity += item.quantity;
      } else {
        lines.set(key, {
          label: `${item.product_name_en} (${item.variant_label}${
            item.cutting_name ? `, ${item.cutting_name}` : ""
          })`,
          totalWeightG: weight,
          totalQuantity: item.quantity,
        });
      }
    }
  }

  return [...lines.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Candidate reschedule targets: the slot's own date and the day after (the freshness window admin_reschedule_order enforces). */
export async function listNearbySlots(slotDate: string) {
  const supabase = await createClient();
  const next = new Date(`${slotDate}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const nextDate = next.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("delivery_slots")
    .select("id, slot_date, start_time, end_time, is_blocked")
    .in("slot_date", [slotDate, nextDate])
    .eq("is_blocked", false)
    .order("slot_date")
    .order("start_time");

  if (error) throw new Error(`Could not load nearby slots: ${error.message}`);
  return data;
}

export async function listSlotPicker(days = 14) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("available_delivery_slots", {
    p_zone_id: undefined,
    p_days: days,
  });

  if (error) throw new Error(`Could not load slots: ${error.message}`);
  return data;
}

export async function listEligibleRiders() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("delivery_personnel")
    .select("profile_id, code, vehicle_number, slot_order_capacity")
    .eq("is_active", true)
    .order("code");

  if (error) throw new Error(`Could not load riders: ${error.message}`);
  return data;
}

export async function suggestAssignments(slotId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("suggest_rider_assignments", { p_slot_id: slotId });
  if (error) throw new Error(`Could not compute dispatch suggestions: ${error.message}`);
  return data;
}

export async function getRiderLocation(riderProfileId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("rider_locations")
    .select("location, accuracy_m, heading, speed_mps, active_order_id, recorded_at, updated_at")
    .eq("rider_profile_id", riderProfileId)
    .maybeSingle();

  if (error) throw new Error(`Could not load rider location: ${error.message}`);
  return data;
}

export async function listCashBalances() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("v_rider_cash_balance")
    .select("rider_profile_id, rider_code, uncollected_cash_paise, pending_collection_paise, unsettled_order_count")
    .order("rider_code");

  if (error) throw new Error(`Could not load cash balances: ${error.message}`);
  return data;
}

export async function listSettlements(riderProfileId?: string) {
  const supabase = await createClient();

  let query = supabase
    .from("cod_settlements")
    .select(
      "id, rider_profile_id, expected_total_paise, collected_total_paise, order_count, status, settled_at, notes, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (riderProfileId) query = query.eq("rider_profile_id", riderProfileId);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load settlements: ${error.message}`);
  return data;
}

export type SlotOrderRow = Awaited<ReturnType<typeof listOrdersForSlot>>[number];
export type DispatchSuggestion = Awaited<ReturnType<typeof suggestAssignments>>[number];
export type CashBalanceRow = Awaited<ReturnType<typeof listCashBalances>>[number];
export type SettlementRow = Awaited<ReturnType<typeof listSettlements>>[number];
