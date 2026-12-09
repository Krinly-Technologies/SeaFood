import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function listZones() {
  const supabase = await createClient();

  // `boundary`/`center` are `geography` columns — PostgREST serializes those
  // as raw EWKB hex text, not parsed GeoJSON, so they're read here through
  // the delivery_zone_center_lat/_lng/_boundary_geojson computed columns
  // (20261209000400_fix_delivery_zone_geometry_computed_columns.sql)
  // instead, which still runs after delivery_zones_select_public's RLS row
  // filter (unlike a view, which would run as the view owner and bypass it).
  const { data, error } = await supabase
    .from("delivery_zones")
    .select(
      `id, name, description, radius_m, delivery_fee_paise, min_order_paise,
       max_orders_per_slot, sort_order, is_active,
       center_lat:delivery_zone_center_lat, center_lng:delivery_zone_center_lng,
       boundary_geojson:delivery_zone_boundary_geojson`,
    )
    .order("sort_order")
    .order("name");

  if (error) throw new Error(`Could not load delivery zones: ${error.message}`);

  return data.map((zone) => ({
    ...zone,
    shape: zone.boundary_geojson
      ? ("polygon" as const)
      : zone.radius_m !== null
        ? ("radius" as const)
        : ("none" as const),
  }));
}

export async function listSlotTemplates() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("delivery_slot_templates")
    .select(
      `id, name, start_time, end_time, days_of_week, capacity_orders,
       cutoff_minutes_before_start, advance_booking_days, sort_order, is_active`,
    )
    .order("sort_order")
    .order("start_time");

  if (error) throw new Error(`Could not load slot templates: ${error.message}`);
  return data;
}

/**
 * Upcoming slots with their *effective* capacity.
 *
 * Goes through available_delivery_slots() rather than reading delivery_slots
 * directly: that function materialises missing slots, sweeps expired holds, and
 * applies the rider and preparation ceilings — so the admin sees the same numbers
 * a customer would.
 */
export async function listUpcomingSlots(days = 7) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("available_delivery_slots", {
    p_zone_id: undefined,
    p_days: days,
  });

  if (error) throw new Error(`Could not load delivery slots: ${error.message}`);
  return data;
}

export async function listRiders() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("delivery_personnel")
    .select(
      `profile_id, code, vehicle_number, slot_order_capacity, is_active,
       profiles ( id, full_name, phone, is_active )`,
    )
    .order("code");

  if (error) throw new Error(`Could not load riders: ${error.message}`);
  return data;
}

/**
 * Accounts that could be made riders.
 *
 * Only accounts that already hold the delivery role appear: a rider login is
 * created server-side with `npm run provision`, never promoted from a customer
 * account in the UI.
 */
export async function listRiderCandidates() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role, delivery_personnel ( profile_id )")
    .eq("role", "delivery")
    .order("full_name");

  if (error) throw new Error(`Could not load delivery accounts: ${error.message}`);

  return data
    .filter((profile) => !profile.delivery_personnel)
    .map((profile) => ({
      id: profile.id,
      label: profile.full_name ?? profile.phone ?? profile.id.slice(0, 8),
    }));
}

export async function listClosures() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("store_closures")
    .select("closure_date, reason")
    .gte("closure_date", new Date().toISOString().slice(0, 10))
    .order("closure_date");

  if (error) throw new Error(`Could not load closures: ${error.message}`);
  return data;
}

export async function getStoreProfile() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("store_profile")
    .select(
      `name, address_line, city, pincode, contact_phone,
       prep_lead_minutes, prep_capacity_per_slot`,
    )
    .maybeSingle();

  if (error) throw new Error(`Could not load the store profile: ${error.message}`);
  return data;
}

/**
 * The store's coordinates as plain numbers.
 *
 * Goes through store_location() rather than selecting the geography column:
 * PostgREST returns geography as an opaque encoding, and the function keeps the
 * projection logic in one place.
 */
export async function getStoreLocation() {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("store_location");

  if (error) throw new Error(`Could not load the store location: ${error.message}`);
  return data?.[0] ?? null;
}

export async function listStoreHours() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("store_hours")
    .select("day_of_week, open_time, close_time, is_closed")
    .order("day_of_week");

  if (error) throw new Error(`Could not load opening hours: ${error.message}`);
  return data;
}

export type ZoneRow = Awaited<ReturnType<typeof listZones>>[number];
export type SlotTemplateRow = Awaited<ReturnType<typeof listSlotTemplates>>[number];
export type SlotRow = Awaited<ReturnType<typeof listUpcomingSlots>>[number];
export type RiderRow = Awaited<ReturnType<typeof listRiders>>[number];
