import { z } from "zod";

import {
  checkbox,
  indianPhone,
  indianPincode,
  latitude,
  longitude,
  optionalText,
  rupeeAmount,
  sortOrder,
} from "./common";

// A zone is serviceable either by a radius around a point or by a drawn polygon.
// Neither needs a paid map provider to evaluate.
export const zoneInputSchema = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(2, { error: "Enter a zone name" }).max(80),
    description: optionalText(300),
    shape: z.enum(["radius", "polygon"]),
    center_lat: latitude.optional(),
    center_lng: longitude.optional(),
    radius_m: z.coerce
      .number()
      .int()
      .positive({ error: "Enter a radius in metres" })
      // Up to ~half Earth's circumference, so a zone can genuinely cover
      // every address on the planet from one centre point if the business
      // chooses not to restrict delivery geographically at all.
      .max(20_100_000)
      .optional(),
    // GeoJSON Polygon or MultiPolygon, as produced by any map drawing tool.
    boundary_geojson: optionalText(200_000),
    delivery_fee_paise: rupeeAmount(10_000),
    min_order_paise: rupeeAmount(100_000),
    max_orders_per_slot: z.coerce.number().int().positive().max(1000).optional(),
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .refine(
    (v) =>
      v.shape !== "radius" ||
      (v.center_lat !== undefined && v.center_lng !== undefined && v.radius_m !== undefined),
    {
      error: "A radius zone needs a centre latitude, longitude and radius",
      path: ["radius_m"],
    },
  )
  .refine((v) => v.shape !== "polygon" || Boolean(v.boundary_geojson), {
    error: "Paste the zone's GeoJSON polygon",
    path: ["boundary_geojson"],
  })
  .refine(
    (v) => {
      if (v.shape !== "polygon" || !v.boundary_geojson) return true;
      // Fail here with a field error rather than letting PostGIS reject it.
      try {
        const parsed: unknown = JSON.parse(v.boundary_geojson);
        const type = (parsed as { type?: unknown })?.type;
        return type === "Polygon" || type === "MultiPolygon";
      } catch {
        return false;
      }
    },
    { error: "Must be valid GeoJSON of type Polygon or MultiPolygon", path: ["boundary_geojson"] },
  );

export const slotTemplateInputSchema = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(2, { error: "Enter a name" }).max(60),
    start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Use HH:MM" }),
    end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Use HH:MM" }),
    days_of_week: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1, { error: "Pick at least one day" }),
    capacity_orders: z.coerce
      .number()
      .int()
      .positive({ error: "Enter a capacity" })
      .max(500),
    cutoff_minutes_before_start: z.coerce.number().int().min(0).max(10_080),
    advance_booking_days: z.coerce.number().int().positive().max(60),
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .refine((v) => v.end_time > v.start_time, {
    error: "The window must end after it starts",
    path: ["end_time"],
  });

export const slotCapacitySchema = z.object({
  slot_id: z.uuid(),
  capacity: z.coerce.number().int().positive({ error: "Enter a capacity" }).max(500),
});

export const slotBlockSchema = z.object({
  slot_id: z.uuid(),
  blocked: z.coerce.boolean(),
  reason: optionalText(200),
});

export const riderInputSchema = z.object({
  profile_id: z.uuid({ error: "Choose an account" }),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,12}$/, { error: "2–12 uppercase letters or digits" }),
  vehicle_number: optionalText(20),
  slot_order_capacity: z.coerce
    .number()
    .int()
    .positive({ error: "Enter how many orders per slot" })
    .max(50),
  is_active: checkbox,
});

export const riderAvailabilitySchema = z.object({
  rider_profile_id: z.uuid(),
  available_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Pick a date" }),
  is_available: z.coerce.boolean(),
  slot_order_capacity: z.coerce.number().int().positive().max(50).optional(),
});

export const closureSchema = z.object({
  closure_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Pick a date" }),
  reason: optionalText(200),
});

export const storeProfileSchema = z.object({
  name: z.string().trim().min(2, { error: "Enter the store name" }).max(120),
  address_line: optionalText(200),
  city: z.string().trim().min(2).max(80).default("Chennai"),
  pincode: indianPincode.optional().or(z.literal("").transform(() => undefined)),
  contact_phone: indianPhone.optional().or(z.literal("").transform(() => undefined)),
  latitude: latitude.optional(),
  longitude: longitude.optional(),
  prep_lead_minutes: z.coerce.number().int().min(0).max(1440),
  prep_capacity_per_slot: z.coerce.number().int().positive().max(1000),
});

export const storeHoursSchema = z.object({
  day_of_week: z.coerce.number().int().min(0).max(6),
  is_closed: checkbox,
  open_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Use HH:MM" })
    .optional()
    .or(z.literal("").transform(() => undefined)),
  close_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Use HH:MM" })
    .optional()
    .or(z.literal("").transform(() => undefined)),
});
