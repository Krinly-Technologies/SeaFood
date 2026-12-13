"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Notice } from "@/components/ui/surfaces";
import {
  adminAssignRiderAction,
  adminForceConfirmDeliveryAction,
  adminRescheduleOrderAction,
  adminReturnUndeliverableAction,
} from "@/lib/actions/dispatch";

export function AssignRiderForm({
  orderId,
  slotId,
  riders,
  suggestedRiderProfileId,
}: {
  orderId: string;
  slotId: string;
  riders: { profile_id: string; code: string }[];
  suggestedRiderProfileId?: string;
}) {
  const [state, formAction] = useActionState(adminAssignRiderAction, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="slot_id" value={slotId} />
      <select
        name="rider_profile_id"
        defaultValue={suggestedRiderProfileId ?? ""}
        required
        className="h-8 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-2 text-xs focus:border-ink focus:outline-none sm:flex-none"
      >
        <option value="" disabled>
          Choose rider
        </option>
        {riders.map((rider) => (
          <option key={rider.profile_id} value={rider.profile_id}>
            {rider.code}
          </option>
        ))}
      </select>
      <SubmitButton size="sm" variant="secondary">
        Assign
      </SubmitButton>
      {state?.message && !state.ok && (
        <span className="text-xs text-danger">{state.message}</span>
      )}
    </form>
  );
}

export function RescheduleOrderForm({
  orderId,
  candidateSlots,
}: {
  orderId: string;
  candidateSlots: { slot_id: string; label: string }[];
}) {
  const [state, formAction] = useActionState(adminRescheduleOrderAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-2 rounded-lg border border-line-strong bg-surface-sunken p-3">
      <input type="hidden" name="order_id" value={orderId} />
      <select
        name="new_slot_id"
        required
        className="h-8 rounded-lg border border-line-strong bg-surface px-2 text-xs focus:border-ink focus:outline-none"
      >
        <option value="" disabled>
          Choose a near-term slot (within 1 day)
        </option>
        {candidateSlots.map((slot) => (
          <option key={slot.slot_id} value={slot.slot_id}>
            {slot.label}
          </option>
        ))}
      </select>
      <textarea
        name="reason"
        required
        rows={2}
        placeholder="Reason for rescheduling"
        className="w-full rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs focus:border-ink focus:outline-none"
      />
      <SubmitButton size="sm" variant="secondary" className="self-start">
        Reschedule
      </SubmitButton>
      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}

export function ReturnUndeliverableForm({ orderId }: { orderId: string }) {
  const [state, formAction] = useActionState(adminReturnUndeliverableAction, undefined);

  return (
    <form
      action={formAction}
      className="flex flex-col gap-2 rounded-lg border border-danger/30 bg-danger-soft p-3"
      onSubmit={(event) => {
        if (
          !window.confirm(
            "Cancel this order and write off its stock as unsellable? This cannot be undone and the stock will NOT return to available inventory.",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="order_id" value={orderId} />
      <textarea
        name="reason"
        required
        rows={2}
        placeholder="Why is this order unsellable? (e.g. spoiled in transit)"
        className="w-full rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs focus:border-ink focus:outline-none"
      />
      <SubmitButton size="sm" variant="danger" className="self-start">
        Return as unsellable
      </SubmitButton>
      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}

export function ForceConfirmDeliveryForm({ orderId, totalPaise }: { orderId: string; totalPaise: number }) {
  const [state, formAction] = useActionState(adminForceConfirmDeliveryAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-2 rounded-lg border border-line-strong bg-surface-sunken p-3">
      <input type="hidden" name="order_id" value={orderId} />
      <p className="text-xs text-text-muted">
        Audited exception — bypasses the delivery PIN. Use only when the PIN genuinely cannot be
        used (e.g. lost SMS, customer verified by phone).
      </p>
      <textarea
        name="reason"
        required
        rows={2}
        placeholder="Reason for bypassing the PIN"
        className="w-full rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs focus:border-ink focus:outline-none"
      />
      <label className="flex items-center gap-2 text-xs text-text-muted">
        Cash collected (₹, optional)
        <input
          name="cash_collected_rupees"
          type="number"
          step="0.01"
          min="0"
          defaultValue={(totalPaise / 100).toFixed(2)}
          className="h-8 w-28 rounded-lg border border-line-strong bg-surface px-2 text-sm focus:border-ink focus:outline-none"
        />
      </label>
      <SubmitButton size="sm" variant="secondary" className="self-start">
        Confirm delivery without PIN
      </SubmitButton>
      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}
