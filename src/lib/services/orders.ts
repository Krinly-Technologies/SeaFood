import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type OrderStatus = Database["public"]["Enums"]["order_status"];

const ORDER_SUMMARY_SELECT = `id, order_number, status, payment_status, source,
   recipient_name, recipient_phone, address_line1, address_line2, landmark, city, pincode,
   zone_name, slot_date, slot_start_time, slot_end_time,
   subtotal_paise, delivery_fee_paise, discount_paise, total_paise, coupon_code,
   customer_note, cancellation_reason, placed_at, confirmed_at, dispatched_at,
   delivered_at, cancelled_at,
   rider_profile_id, rider_assigned_at, cod_collected_paise, packing_checklist,
   delivery_personnel ( code )` as const;

const ORDER_ITEMS_SELECT =
  `id, product_id, variant_id, product_name_en, product_name_ta, variant_label,
   cutting_name, pack_weight_g, unit_price_paise, cleaning_charge_paise,
   cutting_charge_paise, quantity, line_total_paise` as const;

// RLS scopes this to the signed-in customer's own rows — see orders_select_own_or_admin.
export async function listMyOrders() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_SUMMARY_SELECT)
    .order("placed_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(`Could not load your orders: ${error.message}`);
  return data;
}

export async function getMyOrder(orderNumber: string) {
  const supabase = await createClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select(ORDER_SUMMARY_SELECT)
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error) throw new Error(`Could not load this order: ${error.message}`);
  if (!order) return null;

  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select(ORDER_ITEMS_SELECT)
    .eq("order_id", order.id)
    .order("created_at");

  if (itemsError)
    throw new Error(`Could not load the order items: ${itemsError.message}`);

  const { data: events } = await supabase
    .from("order_events")
    .select("event_type, from_status, to_status, created_at")
    .eq("order_id", order.id)
    .order("created_at");

  // Only fetch the PIN for a status it could actually exist for — avoids a
  // pointless RPC round trip (and a confusing null) on every other status.
  let deliveryPin: string | null = null;
  if (order.status === "ready_for_dispatch" || order.status === "dispatched") {
    const { data: pin } = await supabase.rpc("get_my_delivery_pin", {
      p_order_id: order.id,
    });
    deliveryPin = pin ?? null;
  }

  return { order, items, events: events ?? [], deliveryPin };
}

export type AdminOrderFilter = {
  status?: OrderStatus;
  search?: string;
};

// Admin inbox — every order, newest first, with item counts folded in so the
// list view needs no N+1.
export async function listAdminOrders(filter?: AdminOrderFilter) {
  const supabase = await createClient();

  let query = supabase
    .from("orders")
    .select(
      `id, order_number, status, payment_status, source, recipient_name, recipient_phone,
       zone_name, slot_date, slot_start_time, slot_end_time, total_paise, placed_at,
       order_items ( id )`,
    )
    .order("placed_at", { ascending: false })
    .limit(200);

  if (filter?.status) {
    query = query.eq("status", filter.status);
  }

  if (filter?.search && filter.search.trim().length > 0) {
    const term = filter.search.trim();
    query = query.or(
      `order_number.ilike.%${term}%,recipient_name.ilike.%${term}%,recipient_phone.ilike.%${term}%`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(`Could not load orders: ${error.message}`);

  return data.map(({ order_items, ...order }) => ({
    ...order,
    item_count: order_items.length,
  }));
}

export async function getAdminOrder(orderId: string) {
  const supabase = await createClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select(`${ORDER_SUMMARY_SELECT}, customer_profile_id`)
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw new Error(`Could not load this order: ${error.message}`);
  if (!order) return null;

  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select(ORDER_ITEMS_SELECT)
    .eq("order_id", orderId)
    .order("created_at");

  if (itemsError)
    throw new Error(`Could not load the order items: ${itemsError.message}`);

  const { data: events } = await supabase
    .from("order_events")
    .select("event_type, from_status, to_status, metadata, created_at")
    .eq("order_id", orderId)
    .order("created_at");

  return { order, items, events: events ?? [] };
}

export type MyOrderSummary = Awaited<ReturnType<typeof listMyOrders>>[number];
export type MyOrderDetail = NonNullable<Awaited<ReturnType<typeof getMyOrder>>>;
export type AdminOrderSummary = Awaited<
  ReturnType<typeof listAdminOrders>
>[number];
export type AdminOrderDetail = NonNullable<
  Awaited<ReturnType<typeof getAdminOrder>>
>;
