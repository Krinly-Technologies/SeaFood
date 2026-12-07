"use client";

import { useActionState, useState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/field";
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

export function ZoneForm({
  initial,
}: {
  initial?: {
    id: string;
    name: string;
    description: string | null;
    radius_m: number | null;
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
          Checked with PostGIS. No map provider or paid API is involved.
        </p>

        <Field label="Defined by" htmlFor="shape" required>
          <Select
            name="shape"
            value={shape}
            onChange={(event) => setShape(event.target.value as "radius" | "polygon")}
          >
            <option value="radius">A radius around a point</option>
            <option value="polygon">A drawn boundary (GeoJSON)</option>
          </Select>
        </Field>

        {shape === "radius" ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Centre latitude"
              htmlFor="center_lat"
              required
              errors={state?.fieldErrors?.center_lat}
            >
              <Input name="center_lat" type="number" step="any" placeholder="13.0827" />
            </Field>
            <Field
              label="Centre longitude"
              htmlFor="center_lng"
              required
              errors={state?.fieldErrors?.center_lng}
            >
              <Input name="center_lng" type="number" step="any" placeholder="80.2707" />
            </Field>
            <Field
              label="Radius"
              htmlFor="radius_m"
              hint="Metres"
              required
              errors={state?.fieldErrors?.radius_m}
            >
              <Input
                name="radius_m"
                type="number"
                min="1"
                defaultValue={initial?.radius_m ?? 6000}
              />
            </Field>
          </div>
        ) : (
          <Field
            label="Boundary GeoJSON"
            htmlFor="boundary_geojson"
            hint="A Polygon or MultiPolygon, as exported by any map drawing tool."
            required
            errors={state?.fieldErrors?.boundary_geojson}
          >
            <Textarea
              name="boundary_geojson"
              rows={5}
              className="font-mono text-xs"
              placeholder='{"type":"Polygon","coordinates":[[[80.27,13.10],[80.32,13.10],[80.32,13.15],[80.27,13.15],[80.27,13.10]]]}'
            />
          </Field>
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

        <div className="grid grid-cols-2 gap-4">
          <Field label="City" htmlFor="city" errors={state?.fieldErrors?.city}>
            <Input name="city" defaultValue={initial?.city ?? "Chennai"} />
          </Field>
          <Field label="Pincode" htmlFor="pincode" errors={state?.fieldErrors?.pincode}>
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
