-- Annai Fish World · Inventory functions
--
-- LOCK ORDER (every function in this project obeys it, to rule out deadlocks):
--   1. advisory lock for the reservation expiry sweep
--   2. checkout_reservations   (ascending id)
--   3. delivery_slots
--   4. product_stock           (ascending product_id)
--   5. inventory_batches       (ascending received_at within a product)
--
-- All stock mutation goes through these functions. They are SECURITY DEFINER and
-- therefore each one re-checks authorization itself.

-- ---------------------------------------------------------------------------
-- FIFO batch draw-down
--
-- Internal. Attributes grams leaving the shop to the batches they came from, so
-- procurement cost stays traceable. Assumes product_stock is already locked by
-- the caller.
-- ---------------------------------------------------------------------------

create or replace function public.consume_inventory_fifo(
  p_product_id uuid,
  p_qty_g integer,
  p_as_wastage boolean,
  p_movement public.stock_movement_type,
  p_reference_type text,
  p_reference_id uuid,
  p_note text,
  p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_remaining integer := p_qty_g;
  v_take integer;
  v_batch record;
begin
  if p_qty_g <= 0 then
    raise exception 'Quantity must be positive' using errcode = '22023';
  end if;

  for v_batch in
    select id, remaining_g
    from public.inventory_batches
    where product_id = p_product_id
      and remaining_g > 0
    -- True FIFO: seq breaks received_at ties deterministically by insertion order.
    order by received_at, seq
    for update
  loop
    exit when v_remaining <= 0;

    v_take := least(v_remaining, v_batch.remaining_g);

    if p_as_wastage then
      update public.inventory_batches
         set wasted_qty_g = wasted_qty_g + v_take
       where id = v_batch.id;
    else
      update public.inventory_batches
         set consumed_qty_g = consumed_qty_g + v_take
       where id = v_batch.id;
    end if;

    insert into public.stock_movements
      (product_id, batch_id, movement_type, qty_g,
       reference_type, reference_id, note, created_by)
    values
      (p_product_id, v_batch.id, p_movement, -v_take,
       p_reference_type, p_reference_id, p_note, p_actor);

    v_remaining := v_remaining - v_take;
  end loop;

  -- Stock can legitimately exceed batch coverage after a positive manual
  -- adjustment. Record the shortfall against no batch rather than failing.
  if v_remaining > 0 then
    insert into public.stock_movements
      (product_id, batch_id, movement_type, qty_g,
       reference_type, reference_id, note, created_by)
    values
      (p_product_id, null, p_movement, -v_remaining,
       p_reference_type, p_reference_id,
       coalesce(p_note || ' · ', '') || 'no batch coverage', p_actor);
  end if;
end;
$$;

revoke all on function public.consume_inventory_fifo(
  uuid, integer, boolean, public.stock_movement_type, text, uuid, text, uuid
) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Receive fresh stock
-- ---------------------------------------------------------------------------

create or replace function public.receive_inventory(
  p_product_id uuid,
  p_received_qty_g integer,
  p_procurement_cost_paise_per_kg integer default null,
  p_source_name text default null,
  p_source_contact text default null,
  p_business_date date default null,
  p_notes text default null
)
returns public.inventory_batches
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_batch public.inventory_batches;
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Only administrators may receive stock' using errcode = '42501';
  end if;

  if p_received_qty_g is null or p_received_qty_g <= 0 then
    raise exception 'Received quantity must be positive' using errcode = '22023';
  end if;

  perform 1 from public.products where id = p_product_id and is_active;
  if not found then
    raise exception 'Product % not found or inactive', p_product_id using errcode = 'P0002';
  end if;

  insert into public.inventory_batches (
    product_id, business_date, source_name, source_contact,
    procurement_cost_paise_per_kg, received_qty_g, notes, received_by
  )
  values (
    p_product_id,
    coalesce(p_business_date, public.business_today()),
    p_source_name, p_source_contact,
    p_procurement_cost_paise_per_kg, p_received_qty_g, p_notes, v_actor
  )
  returning * into v_batch;

  update public.product_stock
     set available_g = available_g + p_received_qty_g,
         updated_at = now()
   where product_id = p_product_id;

  insert into public.stock_movements
    (product_id, batch_id, movement_type, qty_g, reference_type, reference_id, note, created_by)
  values
    (p_product_id, v_batch.id, 'receipt', p_received_qty_g,
     'inventory_batch', v_batch.id, p_notes, v_actor);

  return v_batch;
end;
$$;

revoke all on function public.receive_inventory(uuid, integer, integer, text, text, date, text)
  from public, anon;
grant execute on function public.receive_inventory(uuid, integer, integer, text, text, date, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Counter sale (shared inventory: an offline sale reduces online availability)
-- ---------------------------------------------------------------------------

create or replace function public.record_offline_sale(
  p_product_id uuid,
  p_qty_g integer,
  p_note text default null
)
returns public.product_stock
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_stock public.product_stock;
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Only administrators may record counter sales' using errcode = '42501';
  end if;

  if p_qty_g is null or p_qty_g <= 0 then
    raise exception 'Quantity must be positive' using errcode = '22023';
  end if;

  select * into v_stock
  from public.product_stock
  where product_id = p_product_id
  for update;

  if not found then
    raise exception 'No stock record for product %', p_product_id using errcode = 'P0002';
  end if;

  if v_stock.available_g < p_qty_g then
    raise exception
      'Insufficient stock: % g available, % g requested',
      v_stock.available_g, p_qty_g
      using errcode = '23514';
  end if;

  update public.product_stock
     set available_g = available_g - p_qty_g,
         sold_g = sold_g + p_qty_g,
         updated_at = now()
   where product_id = p_product_id
  returning * into v_stock;

  perform public.consume_inventory_fifo(
    p_product_id, p_qty_g, false, 'sale_offline',
    'counter_sale', null, coalesce(p_note, 'Counter sale'), v_actor
  );

  return v_stock;
end;
$$;

revoke all on function public.record_offline_sale(uuid, integer, text) from public, anon;
grant execute on function public.record_offline_sale(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Wastage
-- ---------------------------------------------------------------------------

create or replace function public.record_wastage(
  p_product_id uuid,
  p_qty_g integer,
  p_reason text
)
returns public.product_stock
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_stock public.product_stock;
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Only administrators may record wastage' using errcode = '42501';
  end if;

  if p_qty_g is null or p_qty_g <= 0 then
    raise exception 'Quantity must be positive' using errcode = '22023';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required for wastage' using errcode = '22023';
  end if;

  select * into v_stock
  from public.product_stock
  where product_id = p_product_id
  for update;

  if not found then
    raise exception 'No stock record for product %', p_product_id using errcode = 'P0002';
  end if;

  if v_stock.available_g < p_qty_g then
    raise exception
      'Cannot write off % g — only % g available',
      p_qty_g, v_stock.available_g
      using errcode = '23514';
  end if;

  update public.product_stock
     set available_g = available_g - p_qty_g,
         wasted_g = wasted_g + p_qty_g,
         updated_at = now()
   where product_id = p_product_id
  returning * into v_stock;

  perform public.consume_inventory_fifo(
    p_product_id, p_qty_g, true, 'wastage',
    'wastage', null, p_reason, v_actor
  );

  perform public.log_audit_event(
    'wastage', 'products', p_product_id::text,
    null, jsonb_build_object('qty_g', p_qty_g, 'reason', p_reason)
  );

  return v_stock;
end;
$$;

revoke all on function public.record_wastage(uuid, integer, text) from public, anon;
grant execute on function public.record_wastage(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Manual correction (stock-take). Signed delta.
-- ---------------------------------------------------------------------------

create or replace function public.adjust_stock(
  p_product_id uuid,
  p_delta_g integer,
  p_reason text
)
returns public.product_stock
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_stock public.product_stock;
  v_actor uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Only administrators may adjust stock' using errcode = '42501';
  end if;

  if p_delta_g is null or p_delta_g = 0 then
    raise exception 'Adjustment must be non-zero' using errcode = '22023';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A reason is required for a stock adjustment' using errcode = '22023';
  end if;

  select * into v_stock
  from public.product_stock
  where product_id = p_product_id
  for update;

  if not found then
    raise exception 'No stock record for product %', p_product_id using errcode = 'P0002';
  end if;

  -- Reserved grams are committed to live checkouts; an adjustment must not eat them.
  if p_delta_g < 0 and v_stock.available_g < abs(p_delta_g) then
    raise exception
      'Cannot reduce by % g — only % g unreserved',
      abs(p_delta_g), v_stock.available_g
      using errcode = '23514';
  end if;

  update public.product_stock
     set available_g = available_g + p_delta_g,
         updated_at = now()
   where product_id = p_product_id
  returning * into v_stock;

  if p_delta_g < 0 then
    perform public.consume_inventory_fifo(
      p_product_id, abs(p_delta_g), true, 'adjustment',
      'adjustment', null, p_reason, v_actor
    );
  else
    insert into public.stock_movements
      (product_id, movement_type, qty_g, reference_type, note, created_by)
    values
      (p_product_id, 'adjustment', p_delta_g, 'adjustment', p_reason, v_actor);
  end if;

  perform public.log_audit_event(
    'stock_adjustment', 'products', p_product_id::text,
    jsonb_build_object('available_g', v_stock.available_g - p_delta_g),
    jsonb_build_object('available_g', v_stock.available_g, 'reason', p_reason)
  );

  return v_stock;
end;
$$;

revoke all on function public.adjust_stock(uuid, integer, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Publish / unpublish today's catch
-- ---------------------------------------------------------------------------

create or replace function public.publish_daily_catch(
  p_product_ids uuid[],
  p_available boolean default true
)
returns setof public.products
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_without_stock text[];
begin
  if not public.is_admin() then
    raise exception 'Only administrators may publish the catch' using errcode = '42501';
  end if;

  if p_product_ids is null or array_length(p_product_ids, 1) is null then
    raise exception 'Select at least one product' using errcode = '22023';
  end if;

  -- Publishing something with no sellable stock would show customers an item they
  -- cannot buy, so it is rejected rather than silently allowed.
  if p_available then
    select array_agg(p.name_en order by p.name_en)
      into v_without_stock
    from public.products p
    join public.product_stock s on s.product_id = p.id
    where p.id = any (p_product_ids)
      and s.available_g <= 0;

    if v_without_stock is not null then
      raise exception 'These products have no available stock: %',
        array_to_string(v_without_stock, ', ')
        using errcode = '23514';
    end if;
  end if;

  return query
  update public.products
     set is_available = p_available
   where id = any (p_product_ids)
     and is_active
  returning *;
end;
$$;

revoke all on function public.publish_daily_catch(uuid[], boolean) from public, anon;
grant execute on function public.publish_daily_catch(uuid[], boolean) to authenticated;
