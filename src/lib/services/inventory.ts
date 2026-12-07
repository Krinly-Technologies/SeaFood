import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function listStockOverview() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(
      `id, name_en, name_ta, is_active, is_available, low_stock_threshold_g, sort_order,
       categories ( name_en ),
       product_stock ( available_g, reserved_g, sold_g, wasted_g, updated_at ),
       product_variants ( id, label, pack_weight_g, price_paise, is_active )`,
    )
    .eq("is_active", true)
    // A combo never carries its own real stock — see 20261206000200_combos.sql
    // — so it has nothing to receive, adjust or write off here.
    .eq("is_combo", false)
    .order("sort_order")
    .order("name_en");

  if (error) throw new Error(`Could not load stock: ${error.message}`);
  return data;
}

export async function listRecentBatches(limit = 25) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("inventory_batches")
    .select(
      `id, business_date, source_name, procurement_cost_paise_per_kg,
       received_qty_g, consumed_qty_g, wasted_qty_g, remaining_g, notes, received_at,
       products ( id, name_en )`,
    )
    .order("received_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load inventory batches: ${error.message}`);
  return data;
}

export async function listStockMovements(limit = 50) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("stock_movements")
    .select(
      `id, movement_type, qty_g, reference_type, reference_id, note, created_at,
       products ( id, name_en )`,
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load the stock ledger: ${error.message}`);
  return data;
}

export type StockRow = Awaited<ReturnType<typeof listStockOverview>>[number];
export type BatchRow = Awaited<ReturnType<typeof listRecentBatches>>[number];
export type MovementRow = Awaited<ReturnType<typeof listStockMovements>>[number];

// Derived once here so the dashboard and the inventory page agree on what
// "low stock" and "out of stock" mean.
export function stockStatus(row: StockRow): "out" | "low" | "ok" {
  const available = row.product_stock?.available_g ?? 0;
  if (available <= 0) return "out";
  if (available < row.low_stock_threshold_g) return "low";
  return "ok";
}
