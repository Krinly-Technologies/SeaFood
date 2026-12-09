-- Annai Fish World · Fix: "duplicate key value violates unique constraint
-- customer_addresses_one_default_idx" when saving a second (or later)
-- address with "set as default" checked.
--
-- customer_addresses_one_default_idx (20261202000200_identity.sql) is a
-- partial unique index enforcing at most one is_default=true, is_active=true
-- row per customer — by design, so the checkout address picker always has an
-- unambiguous default. save_customer_address() set is_default = p_is_default
-- on the new/edited row but never cleared a previously-default row first, so
-- any save with p_is_default = true after the customer already had a default
-- address hit that constraint instead of swapping the default over. The
-- catalogue side of this codebase already has the matching pattern (clear
-- existing defaults, then set the new one) in
-- src/lib/actions/catalogue.ts's upsertCuttingOption — this applies the same
-- fix to the address RPC.

create or replace function public.save_customer_address(
  p_recipient_name text,
  p_recipient_phone text,
  p_line1 text,
  p_city text,
  p_pincode text,
  p_lat double precision,
  p_lng double precision,
  p_id uuid default null,
  p_label text default 'Home',
  p_line2 text default null,
  p_landmark text default null,
  p_is_default boolean default false
)
returns public.customer_addresses
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_row public.customer_addresses;
  v_actor uuid := auth.uid();
  v_location extensions.geography(Point, 4326);
  v_zone_id uuid;
begin
  if v_actor is null then
    raise exception 'Sign in to save an address' using errcode = '42501';
  end if;

  v_location := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  select id into v_zone_id from public.resolve_delivery_zone(p_lat, p_lng);

  if p_is_default then
    update public.customer_addresses
       set is_default = false
     where profile_id = v_actor
       and is_default
       and is_active
       and id is distinct from p_id;
  end if;

  if p_id is null then
    insert into public.customer_addresses (
      profile_id, label, recipient_name, recipient_phone,
      line1, line2, landmark, city, pincode, location, zone_id, is_default
    )
    values (
      v_actor, p_label, trim(p_recipient_name), p_recipient_phone,
      p_line1, p_line2, p_landmark, p_city, p_pincode, v_location, v_zone_id, p_is_default
    )
    returning * into v_row;
  else
    update public.customer_addresses
       set label = p_label,
           recipient_name = trim(p_recipient_name),
           recipient_phone = p_recipient_phone,
           line1 = p_line1,
           line2 = p_line2,
           landmark = p_landmark,
           city = p_city,
           pincode = p_pincode,
           location = v_location,
           zone_id = v_zone_id,
           is_default = p_is_default
     where id = p_id and profile_id = v_actor
    returning * into v_row;

    if v_row.id is null then
      raise exception 'Address not found' using errcode = 'P0002';
    end if;
  end if;

  return v_row;
end;
$$;

revoke all on function public.save_customer_address(
  text, text, text, text, text, double precision, double precision,
  uuid, text, text, text, boolean
) from public, anon;
grant execute on function public.save_customer_address(
  text, text, text, text, text, double precision, double precision,
  uuid, text, text, text, boolean
) to authenticated;
