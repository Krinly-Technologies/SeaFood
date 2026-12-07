"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Notice } from "@/components/ui/surfaces";
import { businessToday } from "@/lib/format";
import { riderSetAvailabilityAction } from "@/lib/actions/rider";

export default function RiderAvailabilityForm({
  defaultCapacity,
}: {
  defaultCapacity: number | null;
}) {
  const [state, formAction] = useActionState(riderSetAvailabilityAction, undefined);

  return (
    <form action={formAction} className="space-y-3 text-sm">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-text-muted">Date</span>
        <input
          type="date"
          name="date"
          required
          min={businessToday()}
          className="h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm focus:border-ink focus:outline-none"
        />
      </label>

      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_available" defaultChecked className="size-4 rounded border-line-strong" />
        <span>Available this day</span>
      </label>

      <label className="block space-y-1">
        <span className="text-xs font-medium text-text-muted">Orders you can take that day (optional)</span>
        <input
          type="number"
          name="slot_order_capacity"
          min={1}
          placeholder={defaultCapacity ? String(defaultCapacity) : "Default"}
          className="h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm focus:border-ink focus:outline-none"
        />
      </label>

      <SubmitButton className="w-full">Save</SubmitButton>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}
