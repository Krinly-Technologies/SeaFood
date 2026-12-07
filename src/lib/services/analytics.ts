import "server-only";

import { createClient } from "@/lib/supabase/server";

// Every row here is real recorded data — revenue/quantity from orders and
// order_items, cost of goods sold and wastage cost from the FIFO batch cost
// stock_movements already tracks (see 20261206000600_analytics.sql). No
// fabricated or estimated metric is introduced.

export async function getAdminSummary() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_summary");

  if (error) throw new Error(`Could not load the summary: ${error.message}`);
  return (
    data[0] ?? {
      revenue_paise: 0,
      order_count: 0,
      gross_profit_paise: 0,
      wastage_cost_paise: 0,
    }
  );
}

export async function listRevenueDaily(days = 30) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_revenue_daily");

  if (error) throw new Error(`Could not load daily revenue: ${error.message}`);
  return data
    .filter((row) => row.business_date !== null)
    .slice(0, days)
    .map((row) => ({
      business_date: row.business_date as string,
      order_count: row.order_count ?? 0,
      subtotal_paise: row.subtotal_paise ?? 0,
      delivery_fee_paise: row.delivery_fee_paise ?? 0,
      discount_paise: row.discount_paise ?? 0,
      revenue_paise: row.revenue_paise ?? 0,
    }));
}

export async function listProductPerformance() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_product_performance");

  if (error) throw new Error(`Could not load product performance: ${error.message}`);
  return data.map((row) => ({
    product_id: row.product_id as string,
    name_en: row.name_en as string,
    is_combo: row.is_combo ?? false,
    category_name: row.category_name,
    qty_sold: row.qty_sold ?? 0,
    revenue_paise: row.revenue_paise ?? 0,
    cogs_paise: row.cogs_paise ?? 0,
    gross_profit_paise: row.gross_profit_paise ?? 0,
    wasted_g: row.wasted_g ?? 0,
    wastage_cost_paise: row.wastage_cost_paise ?? 0,
  }));
}
