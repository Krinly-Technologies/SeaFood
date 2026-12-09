-- Annai Fish World · Fix: /admin/delivery throwing "Cannot read properties
-- of undefined (reading '1')" in listZones().
--
-- listZones() (src/lib/services/delivery.ts) assumed PostgREST returns a
-- `geography` column as a parsed GeoJSON object ({"type":"Point",
-- "coordinates":[lng,lat]}) — that was wrong (and the pre-existing comment
-- claiming it was inherited the same wrong assumption from before this
-- function tried to read center/boundary content rather than just their
-- presence). PostgREST actually returns `geography`/`geometry` columns as
-- their text (hex EWKB) representation, so `center.coordinates` was
-- `undefined`, and `undefined[1]` threw.
--
-- Fixing this in Postgres rather than by parsing EWKB hex in TypeScript, via
-- PostgREST's "computed columns" feature: a SQL function taking the table's
-- row type as its sole argument is selectable exactly like a normal column
-- (https://postgrest.org/en/stable/references/api/computed_fields.html).
-- Crucially this still runs *after* RLS has filtered the row — unlike a
-- view (which would run as its owner, postgres, bypassing
-- delivery_zones_select_public's `is_active or is_admin()` row filter that
-- listZones()'s OTHER caller, the public /delivery-areas page, depends on).

create or replace function public.delivery_zone_center_lat(public.delivery_zones)
returns double precision
language sql
stable
set search_path = pg_catalog, public, extensions
as $$
  select extensions.ST_Y($1.center::extensions.geometry);
$$;

create or replace function public.delivery_zone_center_lng(public.delivery_zones)
returns double precision
language sql
stable
set search_path = pg_catalog, public, extensions
as $$
  select extensions.ST_X($1.center::extensions.geometry);
$$;

create or replace function public.delivery_zone_boundary_geojson(public.delivery_zones)
returns text
language sql
stable
set search_path = pg_catalog, public, extensions
as $$
  select extensions.ST_AsGeoJSON($1.boundary);
$$;

comment on function public.delivery_zone_center_lat(public.delivery_zones) is
  'PostgREST computed column: delivery_zones.center as a plain latitude, for clients that cannot parse EWKB.';
comment on function public.delivery_zone_center_lng(public.delivery_zones) is
  'PostgREST computed column: delivery_zones.center as a plain longitude, for clients that cannot parse EWKB.';
comment on function public.delivery_zone_boundary_geojson(public.delivery_zones) is
  'PostgREST computed column: delivery_zones.boundary as GeoJSON text, for clients that cannot parse EWKB.';

grant execute on function public.delivery_zone_center_lat(public.delivery_zones) to anon, authenticated;
grant execute on function public.delivery_zone_center_lng(public.delivery_zones) to anon, authenticated;
grant execute on function public.delivery_zone_boundary_geojson(public.delivery_zones) to anon, authenticated;
