"use client";

import { useActionState, useState } from "react";
import dynamic from "next/dynamic";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Field, Input, Label, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import {
  saveClosure,
  saveRider,
  saveSlotTemplate,
  saveStoreHours,
  saveStoreProfile,
  saveZone,
  setSlotCapacity,
} from "@/lib/actions/delivery";
import { DAY_NAMES, paiseToRupees } from "@/lib/format";

const rupees = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? "" : String(paiseToRupees(paise));

const RadiusZoneMap = dynamic(
  () => import("./ZoneMapPicker").then((m) => m.RadiusZoneMap),
  { ssr: false, loading: () => <div className="h-80 w-full animate-pulse rounded-xl bg-surface-muted" /> },
);
const PolygonZoneMap = dynamic(
  () => import("./ZoneMapPicker").then((m) => m.PolygonZoneMap),
  { ssr: false, loading: () => <div className="h-80 w-full animate-pulse rounded-xl bg-surface-muted" /> },
);

export function ZoneForm({
  initial,
}: {
  initial?: {
    id: string;
    name: string;
    description: string | null;
    radius_m: number | null;
    center_lat: number | null;
    center_lng: number | null;
    boundary_geojson: string | null;
    delivery_fee_paise: number;
    min_order_paise: number;
    max_orders_per_slot: number | null;
    sort_order: number;
    is_active: boolean;
    shape: "polygon" | "radius" | "none";
  };
}) {
  const [state, formAction] = useActionState(saveZone, undefined);
  const [shape, setShape] = useState<"radius" | "polygon">(
    initial?.shape === "polygon" ? "polygon" : "radius",
  );
  // Defaults to the same Chennai coordinate the map starts centred on (see
  // CHENNAI_CENTER in ZoneMapPicker.tsx) rather than null, so a zone created
  // without ever touching the map still submits a real point instead of an
  // empty string that z.coerce.number() would silently read as 0,0.
  const [center, setCenter] = useState({
    lat: initial?.center_lat ?? 12.9716,
    lng: initial?.center_lng ?? 80.19,
    radiusM: initial?.radius_m ?? 3000,
  });
  const [boundaryGeoJson, setBoundaryGeoJson] = useState<string | null>(
    initial?.boundary_geojson ?? null,
  );

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Zone name" htmlFor="name" required errors={state?.fieldErrors?.name}>
          <Input name="name" defaultValue={initial?.name} required />
        </Field>

        <Field label="Description" htmlFor="description" errors={state?.fieldErrors?.description}>
          <Input name="description" defaultValue={initial?.description ?? ""} />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="px-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          Serviceable area
        </legend>
        <p className="text-xs text-text-muted">
          Drawn on an OpenStreetMap tile — free, no API key, checked server-side with PostGIS.
        </p>

        <Field label="Defined by" htmlFor="shape" required>
          <Select
            name="shape"
            value={shape}
            onChange={(event) => setShape(event.target.value as "radius" | "polygon")}
          >
            <option value="radius">A radius around a point</option>
            <option value="polygon">A drawn boundary</option>
          </Select>
        </Field>

        {shape === "radius" ? (
          <>
            <input type="hidden" name="center_lat" value={center.lat ?? ""} />
            <input type="hidden" name="center_lng" value={center.lng ?? ""} />
            <input type="hidden" name="radius_m" value={center.radiusM} />
            {(state?.fieldErrors?.center_lat ||
              state?.fieldErrors?.center_lng ||
              state?.fieldErrors?.radius_m) && (
              <p className="text-xs text-danger">
                {state.fieldErrors.center_lat?.[0] ??
                  state.fieldErrors.center_lng?.[0] ??
                  state.fieldErrors.radius_m?.[0]}
              </p>
            )}
            <RadiusZoneMap
              lat={center.lat}
              lng={center.lng}
              radiusM={center.radiusM}
              onChange={(next) => setCenter(next)}
            />
            <p className="text-xs text-text-muted">
              {center.lat !== null && center.lng !== null
                ? `Centre ${center.lat.toFixed(5)}, ${center.lng.toFixed(5)} · ${(center.radiusM / 1000).toFixed(2)} km radius`
                : "Click the map to place this zone's centre."}
            </p>
          </>
        ) : (
          <>
            <input type="hidden" name="boundary_geojson" value={boundaryGeoJson ?? ""} />
            {state?.fieldErrors?.boundary_geojson && (
              <p className="text-xs text-danger">{state.fieldErrors.boundary_geojson[0]}</p>
            )}
            <PolygonZoneMap
              initialGeoJson={initial?.boundary_geojson ?? null}
              onChange={setBoundaryGeoJson}
            />
          </>
        )}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Delivery fee"
          htmlFor="delivery_fee_paise"
          hint="Rupees"
          errors={state?.fieldErrors?.delivery_fee_paise}
        >
          <Input
            name="delivery_fee_paise"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            defaultValue={rupees(initial?.delivery_fee_paise ?? 0)}
          />
        </Field>

        <Field
          label="Minimum order"
          htmlFor="min_order_paise"
          hint="Rupees"
          errors={state?.fieldErrors?.min_order_paise}
        >
          <Input
            name="min_order_paise"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            defaultValue={rupees(initial?.min_order_paise ?? 0)}
          />
        </Field>

        <Field
          label="Max orders per slot"
          htmlFor="max_orders_per_slot"
          hint="Optional ceiling for this area"
          errors={state?.fieldErrors?.max_orders_per_slot}
        >
          <Input
            name="max_orders_per_slot"
            type="number"
            min="1"
            defaultValue={initial?.max_orders_per_slot ?? ""}
          />
        </Field>
      </div>

      <div className="flex items-end gap-6">
        <Field label="Sort order" htmlFor="sort_order" errors={state?.fieldErrors?.sort_order}>
          <Input
            name="sort_order"
            type="number"
            defaultValue={initial?.sort_order ?? 0}
            className="w-24"
          />
        </Field>
        <label className="flex items-center gap-2 pb-2.5 text-sm text-text-strong">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={initial?.is_active ?? true}
            className="size-4 rounded border-line-strong accent-ink"
          />
          Active
        </label>
      </div>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save zone" : "Create zone"}</SubmitButton>
    </form>
  );
}

export function SlotTemplateForm({
  initial,
}: {
  initial?: {
    id: string;
    name: string;
    start_time: string;
    end_time: string;
    days_of_week: number[];
    capacity_orders: number;
    cutoff_minutes_before_start: number;
    advance_booking_days: number;
    sort_order: number;
    is_active: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveSlotTemplate, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name" htmlFor="name" required errors={state?.fieldErrors?.name}>
          <Input name="name" defaultValue={initial?.name} placeholder="Early morning" required />
        </Field>

        <Field label="Starts" htmlFor="start_time" required errors={state?.fieldErrors?.start_time}>
          <Input
            name="start_time"
            type="time"
            defaultValue={initial?.start_time?.slice(0, 5) ?? "07:00"}
            required
          />
        </Field>

        <Field label="Ends" htmlFor="end_time" required errors={state?.fieldErrors?.end_time}>
          <Input
            name="end_time"
            type="time"
            defaultValue={initial?.end_time?.slice(0, 5) ?? "09:00"}
            required
          />
        </Field>
      </div>

      <fieldset>
        <Label className="mb-2">Days this window runs</Label>
        <div className="flex flex-wrap gap-3">
          {DAY_NAMES.map((day, index) => (
            <label key={day} className="flex items-center gap-1.5 text-sm text-text-strong">
              <input
                type="checkbox"
                name="days_of_week[]"
                value={index}
                defaultChecked={initial ? initial.days_of_week.includes(index) : index !== 1}
                className="size-4 rounded border-line-strong accent-ink"
              />
              {day}
            </label>
          ))}
        </div>
        {state?.fieldErrors?.days_of_week && (
          <p className="mt-1 text-xs font-medium text-danger">
            {state.fieldErrors.days_of_week.join(" ")}
          </p>
        )}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Orders per slot"
          htmlFor="capacity_orders"
          hint="Rider and kitchen limits may cap this lower."
          required
          errors={state?.fieldErrors?.capacity_orders}
        >
          <Input
            name="capacity_orders"
            type="number"
            min="1"
            defaultValue={initial?.capacity_orders ?? 10}
            required
          />
        </Field>

        <Field
          label="Booking closes"
          htmlFor="cutoff_minutes_before_start"
          hint="Minutes before the window starts"
          required
          errors={state?.fieldErrors?.cutoff_minutes_before_start}
        >
          <Input
            name="cutoff_minutes_before_start"
            type="number"
            min="0"
            defaultValue={initial?.cutoff_minutes_before_start ?? 120}
            required
          />
        </Field>

        <Field
          label="Bookable ahead"
          htmlFor="advance_booking_days"
          hint="Days"
          required
          errors={state?.fieldErrors?.advance_booking_days}
        >
          <Input
            name="advance_booking_days"
            type="number"
            min="1"
            defaultValue={initial?.advance_booking_days ?? 3}
            required
          />
        </Field>
      </div>

      <div className="flex items-end gap-6">
        <Field label="Sort order" htmlFor="sort_order" errors={state?.fieldErrors?.sort_order}>
          <Input
            name="sort_order"
            type="number"
            defaultValue={initial?.sort_order ?? 0}
            className="w-24"
          />
        </Field>
        <label className="flex items-center gap-2 pb-2.5 text-sm text-text-strong">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={initial?.is_active ?? true}
            className="size-4 rounded border-line-strong accent-ink"
          />
          Active
        </label>
      </div>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save template" : "Create template"}</SubmitButton>
    </form>
  );
}

export function SlotCapacityForm({
  slotId,
  capacity,
}: {
  slotId: string;
  capacity: number;
}) {
  const [state, formAction] = useActionState(setSlotCapacity, undefined);

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="slot_id" value={slotId} />
      <label className="sr-only" htmlFor={`capacity-${slotId}`}>
        Capacity for this slot
      </label>
      <Input
        id={`capacity-${slotId}`}
        name="capacity"
        type="number"
        min="1"
        defaultValue={capacity}
        className="h-8 w-20 py-1 text-sm"
      />
      <SubmitButton variant="secondary" size="sm" pendingLabel="…">
        Set
      </SubmitButton>
      {state?.message && !state.ok && (
        <span className="text-xs font-medium text-danger">{state.message}</span>
      )}
    </form>
  );
}

export function RiderForm({
  accounts,
  initial,
}: {
  accounts: Array<{ id: string; label: string }>;
  initial?: {
    profile_id: string;
    code: string;
    vehicle_number: string | null;
    slot_order_capacity: number;
    is_active: boolean;
  };
}) {
  const [state, formAction] = useActionState(saveRider, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial ? (
        <input type="hidden" name="profile_id" value={initial.profile_id} />
      ) : (
        <Field
          label="Account"
          htmlFor="profile_id"
          hint="Create the login first with: npm run provision -- --role delivery …"
          required
          errors={state?.fieldErrors?.profile_id}
        >
          <Select name="profile_id" defaultValue="" required>
            <option value="" disabled>
              Choose an account…
            </option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Rider code"
          htmlFor="code"
          hint="2–12 uppercase letters or digits"
          required
          errors={state?.fieldErrors?.code}
        >
          <Input name="code" defaultValue={initial?.code} placeholder="RIDER1" required />
        </Field>

        <Field
          label="Vehicle"
          htmlFor="vehicle_number"
          errors={state?.fieldErrors?.vehicle_number}
        >
          <Input name="vehicle_number" defaultValue={initial?.vehicle_number ?? ""} />
        </Field>

        <Field
          label="Orders per slot"
          htmlFor="slot_order_capacity"
          hint="Feeds slot capacity"
          required
          errors={state?.fieldErrors?.slot_order_capacity}
        >
          <Input
            name="slot_order_capacity"
            type="number"
            min="1"
            defaultValue={initial?.slot_order_capacity ?? 4}
            required
          />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm text-text-strong">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={initial?.is_active ?? true}
          className="size-4 rounded border-line-strong accent-ink"
        />
        Active — deactivating also closes their login
      </label>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>{initial ? "Save rider" : "Add rider"}</SubmitButton>
    </form>
  );
}

export function ClosureForm() {
  const [state, formAction] = useActionState(saveClosure, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
      <Field
        label="Date"
        htmlFor="closure_date"
        required
        errors={state?.fieldErrors?.closure_date}
      >
        <Input name="closure_date" type="date" required />
      </Field>

      <Field label="Reason" htmlFor="reason" errors={state?.fieldErrors?.reason} className="flex-1">
        <Input name="reason" placeholder="e.g. Pongal holiday" />
      </Field>

      <div className="pb-0.5">
        <SubmitButton variant="secondary">Add closure</SubmitButton>
      </div>

      {state?.message && (
        <div className="w-full">
          <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
        </div>
      )}
    </form>
  );
}

export function StoreProfileForm({
  initial,
  location,
}: {
  initial: {
    name: string;
    address_line: string | null;
    city: string;
    pincode: string | null;
    contact_phone: string | null;
    prep_lead_minutes: number;
    prep_capacity_per_slot: number;
  } | null;
  location: { latitude: number; longitude: number } | null;
}) {
  const [state, formAction] = useActionState(saveStoreProfile, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Store name" htmlFor="name" required errors={state?.fieldErrors?.name}>
          <Input name="name" defaultValue={initial?.name ?? "Annai Fish World"} required />
        </Field>

        <Field
          label="Contact phone"
          htmlFor="contact_phone"
          errors={state?.fieldErrors?.contact_phone}
        >
          <Input name="contact_phone" type="tel" defaultValue={initial?.contact_phone ?? ""} />
        </Field>

        <Field label="Address" htmlFor="address_line" errors={state?.fieldErrors?.address_line}>
          <Input name="address_line" defaultValue={initial?.address_line ?? ""} />
        </Field>

        <div className="grid grid-cols-2 gap-4 sm:col-span-2 sm:grid-cols-4">
          <Field
            label="City"
            htmlFor="city"
            errors={state?.fieldErrors?.city}
            className="col-span-1 sm:col-span-2"
          >
            <Input name="city" defaultValue={initial?.city ?? "Chennai"} />
          </Field>
          <Field
            label="Pincode"
            htmlFor="pincode"
            errors={state?.fieldErrors?.pincode}
            className="col-span-1 sm:col-span-2"
          >
            <Input name="pincode" defaultValue={initial?.pincode ?? ""} inputMode="numeric" />
          </Field>
        </div>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-line p-4">
        <legend className="px-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          Store location
        </legend>
        <p className="text-xs text-text-muted">
          Used as the reference point for radius-based delivery zones.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Latitude" htmlFor="latitude" errors={state?.fieldErrors?.latitude}>
            <Input
              name="latitude"
              type="number"
              step="any"
              defaultValue={location?.latitude ?? ""}
              placeholder="13.0827"
            />
          </Field>
          <Field label="Longitude" htmlFor="longitude" errors={state?.fieldErrors?.longitude}>
            <Input
              name="longitude"
              type="number"
              step="any"
              defaultValue={location?.longitude ?? ""}
              placeholder="80.2707"
            />
          </Field>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Preparation lead time"
          htmlFor="prep_lead_minutes"
          hint="Minutes needed between an order and the slot starting"
          required
          errors={state?.fieldErrors?.prep_lead_minutes}
        >
          <Input
            name="prep_lead_minutes"
            type="number"
            min="0"
            defaultValue={initial?.prep_lead_minutes ?? 60}
            required
          />
        </Field>

        <Field
          label="Orders the shop can prepare per slot"
          htmlFor="prep_capacity_per_slot"
          hint="Caps every slot regardless of rider count"
          required
          errors={state?.fieldErrors?.prep_capacity_per_slot}
        >
          <Input
            name="prep_capacity_per_slot"
            type="number"
            min="1"
            defaultValue={initial?.prep_capacity_per_slot ?? 20}
            required
          />
        </Field>
      </div>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}

      <SubmitButton>Save store settings</SubmitButton>
    </form>
  );
}

export function StoreHoursRow({
  day,
  initial,
}: {
  day: number;
  initial?: { open_time: string | null; close_time: string | null; is_closed: boolean };
}) {
  const [state, formAction] = useActionState(saveStoreHours, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3 px-5 py-3">
      <input type="hidden" name="day_of_week" value={day} />

      <span className="w-12 text-sm font-medium text-text-strong">{DAY_NAMES[day]}</span>

      <label className="flex items-center gap-1.5 text-sm text-text-muted">
        <input
          type="checkbox"
          name="is_closed"
          defaultChecked={initial?.is_closed ?? false}
          className="size-4 rounded border-line-strong accent-ink"
        />
        Closed
      </label>

      <label className="sr-only" htmlFor={`open-${day}`}>
        Opening time
      </label>
      <Input
        id={`open-${day}`}
        name="open_time"
        type="time"
        defaultValue={initial?.open_time?.slice(0, 5) ?? "06:00"}
        className="h-8 w-28 py-1 text-sm"
      />

      <span className="text-xs text-text-faint">to</span>

      <label className="sr-only" htmlFor={`close-${day}`}>
        Closing time
      </label>
      <Input
        id={`close-${day}`}
        name="close_time"
        type="time"
        defaultValue={initial?.close_time?.slice(0, 5) ?? "20:00"}
        className="h-8 w-28 py-1 text-sm"
      />

      <SubmitButton variant="ghost" size="sm" pendingLabel="…">
        Save
      </SubmitButton>

      {state?.message && (
        <span
          className={`text-xs font-medium ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </span>
      )}
    </form>
  );
}
