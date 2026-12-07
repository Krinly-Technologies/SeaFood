-- Annai Fish World · Admin analytics
--
-- Three read-only views over data this app already records faithfully —
-- no fabricated metrics, no new tables. Revenue and quantity come straight
-- from orders/order_items; cost of goods sold and wastage cost are the real
-- FIFO batch cost already tracked per stock_movements.batch_id
-- (consume_inventory_fifo, 20261202000800_functions_inventory.sql) — not an
-- average or an estimate. A cancelled order contributes to none of them.
--
-- Admin-only, same as every other internal reporting surface (product_stock,
-- inventory_batches): these views expose nothing a customer's RLS wouldn't
-- already forbid them from re-deriving by other means, but they do aggregate
-- across every customer's orders, so they are not SECURITY INVOKER-safe to
-- read by the customers table's RLS alone — gate with an admin-only policy,
-- the same shape as product_stock's.

create view public.v_admin_revenue_daily as
select
  o.slot_date as business_date,
  count(*) as order_count,
  sum(o.subtotal_paise) as subtotal_paise,
  sum(o.delivery_fee_paise) as delivery_fee_paise,
  sum(o.discount_paise) as discount_paise,
  sum(o.total_paise) as revenue_paise
from public.orders o
where o.status <> 'cancelled'
group by o.slot_date
order by o.slot_date desc;

comment on view public.v_admin_revenue_daily is
  'Daily order count and revenue, excluding cancelled orders. Admin-only.';

create view public.v_admin_product_performance as
with sold as (
  select
    oi.product_id,
    sum(oi.quantity) as qty_sold,
    sum(oi.line_total_paise) as revenue_paise
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.status <> 'cancelled'
  group by oi.product_id
),
cogs as (
  -- qty_g is negative for every consuming movement (receipt is the only
  -- positive one) — negate so cost comes out positive.
  select
    sm.product_id,
    sum(-sm.qty_g * ib.procurement_cost_paise_per_kg / 1000.0) as cogs_paise
  from public.stock_movements sm
  join public.inventory_batches ib on ib.id = sm.batch_id
  where sm.movement_type in ('sale_online', 'sale_offline')
  group by sm.product_id
),
wastage as (
  select
    sm.product_id,
    sum(-sm.qty_g) as wasted_g,
    sum(-sm.qty_g * ib.procurement_cost_paise_per_kg / 1000.0) as wastage_cost_paise
  from public.stock_movements sm
  left join public.inventory_batches ib on ib.id = sm.batch_id
  where sm.movement_type = 'wastage'
  group by sm.product_id
)
select
  p.id as product_id,
  p.name_en,
  p.is_combo,
  c.name_en as category_name,
  coalesce(sold.qty_sold, 0) as qty_sold,
  coalesce(sold.revenue_paise, 0) as revenue_paise,
  round(coalesce(cogs.cogs_paise, 0))::bigint as cogs_paise,
  (coalesce(sold.revenue_paise, 0) - round(coalesce(cogs.cogs_paise, 0)))::bigint
    as gross_profit_paise,
  coalesce(wastage.wasted_g, 0) as wasted_g,
  round(coalesce(wastage.wastage_cost_paise, 0))::bigint as wastage_cost_paise
from public.products p
left join public.categories c on c.id = p.category_id
left join sold on sold.product_id = p.id
left join cogs on cogs.product_id = p.id
left join wastage on wastage.product_id = p.id
where coalesce(sold.qty_sold, 0) > 0 or coalesce(wastage.wasted_g, 0) > 0
order by revenue_paise desc;

comment on view public.v_admin_product_performance is
  'Per-product revenue, real FIFO-batch cost of goods sold, gross profit and '
  'wastage cost, excluding cancelled orders. Admin-only.';

create view public.v_admin_summary as
select
  (select coalesce(sum(revenue_paise), 0) from public.v_admin_revenue_daily) as revenue_paise,
  (select coalesce(sum(order_count), 0) from public.v_admin_revenue_daily) as order_count,
  (select coalesce(sum(gross_profit_paise), 0) from public.v_admin_product_performance)
    as gross_profit_paise,
  (select coalesce(sum(wastage_cost_paise), 0) from public.v_admin_product_performance)
    as wastage_cost_paise;

comment on view public.v_admin_summary is
  'All-time totals across every recorded order and stock movement. Admin-only.';

-- Unlike v_variant_availability, these views are not meant to be queried
-- directly via PostgREST at all (that would bypass the is_admin() check
-- below entirely) — revoke the default anon/authenticated grant Supabase's
-- role setup applies to every new object in the public schema.
revoke all on public.v_admin_revenue_daily from public, anon, authenticated;
revoke all on public.v_admin_product_performance from public, anon, authenticated;
revoke all on public.v_admin_summary from public, anon, authenticated;

-- Views do not carry their own RLS — access is controlled by wrapping each in
-- a SECURITY DEFINER function gated on is_admin(), the same pattern
-- available_delivery_slots/get_frequently_bought_with already use, since a
-- plain `grant select` would otherwise let any authenticated role read
-- cross-customer aggregates via PostgREST.

create or replace function public.admin_revenue_daily()
returns setof public.v_admin_revenue_daily
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query select * from public.v_admin_revenue_daily;
end;
$$;

create or replace function public.admin_product_performance()
returns setof public.v_admin_product_performance
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query select * from public.v_admin_product_performance;
end;
$$;

create or replace function public.admin_summary()
returns setof public.v_admin_summary
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query select * from public.v_admin_summary;
end;
$$;

revoke all on function public.admin_revenue_daily() from public, anon;
revoke all on function public.admin_product_performance() from public, anon;
revoke all on function public.admin_summary() from public, anon;
grant execute on function public.admin_revenue_daily() to authenticated;
grant execute on function public.admin_product_performance() to authenticated;
grant execute on function public.admin_summary() to authenticated;
