-- Annai Fish World · Admin configuration functions
--
-- Geography columns cannot be written sensibly through the REST API: the client
-- would have to send a PostGIS binary or rely on a text cast. These functions take
-- plain scalars or GeoJSON and build the geometry server-side, which also keeps
-- validation and the audit trail in one place.

create or replace function public.admin_upsert_delivery_zone(
  p_name text,
  p_delivery_fee_paise integer,
  p_min_order_paise integer,
  p_id uuid default null,
  p_description text default null,
  p_center_lat double precision default null,
  p_center_lng double precision default null,
  p_radius_m integer default null,
  p_boundary_geojson text default null,
  p_max_orders_per_slot integer default null,
  p_sort_order integer default 0,
  p_is_active boolean default true
)
returns public.delivery_zones
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_zone public.delivery_zones;
  v_boundary extensions.geography(MultiPolygon, 4326);
  v_center extensions.geography(Point, 4326);
begin
  if not public.is_admin() then
    raise exception 'Only administrators may manage delivery zones' using errcode = '42501';
  end if;

  if p_boundary_geojson is not null then
    -- ST_Multi normalises a Polygon into the MultiPolygon the column expects.
    v_boundary := st_multi(st_geomfromgeojson(p_boundary_geojson))::geography;
  elsif p_center_lat is not null and p_center_lng is not null then
    v_center := st_setsrid(st_makepoint(p_center_lng, p_center_lat), 4326)::geography;
  end if;

  if v_boundary is null and (v_center is null or p_radius_m is null) then
    raise exception 'A zone needs either a boundary polygon or a centre point with a radius'
      using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.delivery_zones (
      name, description, boundary, center, radius_m,
      delivery_fee_paise, min_order_paise, max_orders_per_slot, sort_order, is_active
    )
    values (
      p_name, p_description, v_boundary, v_center,
      case when v_boundary is null then p_radius_m else null end,
      p_delivery_fee_paise, p_min_order_paise, p_max_orders_per_slot, p_sort_order, p_is_active
    )
    returning * into v_zone;
  else
    update public.delivery_zones
       set name = p_name,
           description = p_description,
           boundary = v_boundary,
           center = v_center,
           radius_m = case when v_boundary is null then p_radius_m else null end,
           delivery_fee_paise = p_delivery_fee_paise,
           min_order_paise = p_min_order_paise,
           max_orders_per_slot = p_max_orders_per_slot,
           sort_order = p_sort_order,
           is_active = p_is_active
     where id = p_id
    returning * into v_zone;

    if v_zone.id is null then
      raise exception 'Zone % not found', p_id using errcode = 'P0002';
    end if;
  end if;

  return v_zone;
end;
$$;

revoke all on function public.admin_upsert_delivery_zone(
  text, integer, integer, uuid, text, double precision, double precision,
  integer, text, integer, integer, boolean
) from public, anon;
grant execute on function public.admin_upsert_delivery_zone(
  text, integer, integer, uuid, text, double precision, double precision,
  integer, text, integer, integer, boolean
) to authenticated;

create or replace function public.admin_update_store_profile(
  p_name text,
  p_prep_lead_minutes integer,
  p_prep_capacity_per_slot integer,
  p_address_line text default null,
  p_city text default 'Chennai',
  p_pincode text default null,
  p_contact_phone text default null,
  p_latitude double precision default null,
  p_longitude double precision default null
)
returns public.store_profile
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_row public.store_profile;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may change store settings' using errcode = '42501';
  end if;

  insert into public.store_profile (
    id, name, address_line, city, pincode, contact_phone, location,
    prep_lead_minutes, prep_capacity_per_slot
  )
  values (
    true, p_name, p_address_line, p_city, p_pincode, p_contact_phone,
    case
      when p_latitude is not null and p_longitude is not null
        then st_setsrid(st_makepoint(p_longitude, p_latitude), 4326)::geography
      else null
    end,
    p_prep_lead_minutes, p_prep_capacity_per_slot
  )
  on conflict (id) do update
    set name = excluded.name,
        address_line = excluded.address_line,
        city = excluded.city,
        pincode = excluded.pincode,
        contact_phone = excluded.contact_phone,
        -- Keep the existing pin if the form did not supply one.
        location = coalesce(excluded.location, public.store_profile.location),
        prep_lead_minutes = excluded.prep_lead_minutes,
        prep_capacity_per_slot = excluded.prep_capacity_per_slot
  returning * into v_row;

  perform public.log_audit_event(
    'store_profile_updated', 'store_profile', 'singleton', null, to_jsonb(v_row) - 'location'
  );

  return v_row;
end;
$$;

revoke all on function public.admin_update_store_profile(
  text, integer, integer, text, text, text, text, double precision, double precision
) from public, anon;
grant execute on function public.admin_update_store_profile(
  text, integer, integer, text, text, text, text, double precision, double precision
) to authenticated;

-- Reading the store pin back for the settings form. The table's `location` column
-- serialises awkwardly over REST, so expose the two numbers directly.
create or replace function public.store_location()
returns table (latitude double precision, longitude double precision)
language sql
stable
security definer
set search_path = pg_catalog, public, extensions
as $$
  select st_y(location::geometry), st_x(location::geometry)
  from public.store_profile
  where id and location is not null;
$$;

grant execute on function public.store_location() to anon, authenticated;
