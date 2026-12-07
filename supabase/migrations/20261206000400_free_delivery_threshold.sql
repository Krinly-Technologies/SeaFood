-- Annai Fish World · Free-delivery threshold
--
-- A plain business_settings row, like max_outstanding_cod_orders — no new
-- table, reusing the generic admin "Business rules" editor
-- (src/app/admin/settings/page.tsx's RulesPanel) with zero new UI code.
-- Value is JSON null by default (not SQL NULL — the column is NOT NULL),
-- which reserve_checkout's `(value #>> '{}')::integer` reads back as SQL
-- NULL, meaning "disabled". An admin enables it by editing the value to a
-- paise amount, e.g. 50000 for ₹500.
--
-- This is the one place that actually sets delivery_fee_paise to 0 once the
-- subtotal clears it (see 20261206000300_functions_combos.sql's
-- reserve_checkout) — so a storefront "add ₹X more for free delivery"
-- message is never a hollow claim.

insert into public.business_settings (key, value, description)
values (
  'free_delivery_threshold_paise',
  'null'::jsonb,
  'Subtotal (paise) at or above which delivery is free. Null disables it.'
)
on conflict (key) do nothing;

-- business_settings itself is admin-only (it also holds operational knobs like
-- max_outstanding_cod_orders) — this narrow RPC is the one thing the cart/
-- checkout UI needs from it, mirroring is_store_open_on's "one fact, publicly
-- readable" shape rather than widening the table's own RLS.
create or replace function public.get_free_delivery_threshold()
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select (value #>> '{}')::integer
  from public.business_settings
  where key = 'free_delivery_threshold_paise';
$$;

revoke all on function public.get_free_delivery_threshold() from public;
grant execute on function public.get_free_delivery_threshold() to anon, authenticated;
