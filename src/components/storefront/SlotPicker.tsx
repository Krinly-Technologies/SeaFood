"use client";

import { formatBusinessDate, formatSlotWindow } from "@/lib/format";

export type SlotOption = {
  slot_id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  remaining: number;
  is_bookable: boolean;
  unavailable_reason: string | null;
};

export default function SlotPicker({
  slots,
  selectedSlotId,
  onSelect,
}: {
  slots: SlotOption[];
  selectedSlotId: string | null;
  onSelect: (slotId: string) => void;
}) {
  const byDate = new Map<string, SlotOption[]>();
  for (const slot of slots) {
    byDate.set(slot.slot_date, [...(byDate.get(slot.slot_date) ?? []), slot]);
  }

  if (slots.length === 0) {
    return <p className="text-sm text-ink/60">No delivery slots are open right now — please check back shortly.</p>;
  }

  return (
    <div className="space-y-4">
      {[...byDate.entries()].map(([date, daySlots]) => (
        <div key={date}>
          <p className="mb-2 text-sm font-medium text-ink">{formatBusinessDate(date)}</p>
          <div className="flex flex-wrap gap-2">
            {daySlots.map((slot) => (
              <button
                key={slot.slot_id}
                type="button"
                disabled={!slot.is_bookable}
                onClick={() => onSelect(slot.slot_id)}
                title={slot.unavailable_reason ?? undefined}
                className={`rounded-lg border px-3 py-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  selectedSlotId === slot.slot_id
                    ? "border-ink bg-ink text-ivory"
                    : "border-ink/20 text-ink hover:border-ink/40"
                }`}
              >
                <span className="block font-medium">
                  {formatSlotWindow(slot.start_time, slot.end_time)}
                </span>
                <span className="block text-[10px] opacity-70">
                  {slot.is_bookable ? `${slot.remaining} left` : slot.unavailable_reason}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
