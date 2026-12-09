-- Annai Fish World · Fix: admin product creation failing with
-- "permission denied for table product_stock"
--
-- public.ensure_product_stock() (20261202000400_inventory.sql) is an AFTER
-- INSERT trigger on public.products that inserts the product's zero-balance
-- row into public.product_stock. It was created as a plain trigger function
-- — no `security definer` — so it ran as whatever role performed the INSERT
-- on products, i.e. `authenticated` for every admin creating a product from
-- the client. 20261207000100_explicit_database_privileges.sql correctly
-- grants `authenticated` only SELECT on product_stock (every other write to
-- it happens inside a SECURITY DEFINER stock RPC, per CLAUDE.md), so the
-- trigger's own insert was rejected with 42501 before RLS even ran.
--
-- Fix: make the trigger function `security definer`, the same pattern every
-- other privileged function in this codebase already follows, with
-- search_path pinned (already was) so it cannot be hijacked via a hostile
-- search_path. It stays narrow in effect: no new row any caller can reach,
-- it still only ever inserts a single zero-balance product_stock row keyed
-- to the product the trigger fired for.

create or replace function public.ensure_product_stock()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.product_stock (product_id)
  values (new.id)
  on conflict (product_id) do nothing;
  return new;
end;
$$;
