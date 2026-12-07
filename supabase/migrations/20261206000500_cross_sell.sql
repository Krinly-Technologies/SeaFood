-- Annai Fish World · "Frequently bought together" cross-sell
--
-- Real co-purchase data, not a fabricated or AI-generated recommendation: for
-- a given product, which other products have most often appeared in the same
-- order. order_items is RLS-restricted to its own order's owner or an admin,
-- so this is a narrow SECURITY DEFINER function returning only product ids
-- and counts — the same "aggregate out, no row-level PII in" shape as
-- available_delivery_slots.

create or replace function public.get_frequently_bought_with(
  p_product_id uuid,
  p_limit integer default 4
)
returns table (
  product_id uuid,
  co_purchase_count bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select oi2.product_id, count(distinct oi1.order_id) as co_purchase_count
  from public.order_items oi1
  join public.order_items oi2
    on oi2.order_id = oi1.order_id
   and oi2.product_id <> oi1.product_id
  join public.products p on p.id = oi2.product_id
  where oi1.product_id = p_product_id
    and p.is_active
    and p.is_available
    and p.is_combo = false
  group by oi2.product_id
  order by co_purchase_count desc, oi2.product_id
  limit greatest(1, least(coalesce(p_limit, 4), 12));
$$;

revoke all on function public.get_frequently_bought_with(uuid, integer) from public;
grant execute on function public.get_frequently_bought_with(uuid, integer) to anon, authenticated;
