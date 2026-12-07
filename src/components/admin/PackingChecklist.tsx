"use client";

import { useActionState } from "react";
import { Printer } from "lucide-react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/surfaces";
import { adminUpdatePackingChecklistAction } from "@/lib/actions/dispatch";

export default function PackingChecklist({
  orderId,
  items,
  initialChecklist,
}: {
  orderId: string;
  items: { id: string; label: string }[];
  initialChecklist: Record<string, boolean>;
}) {
  const [state, formAction] = useActionState(adminUpdatePackingChecklistAction, undefined);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="order_id" value={orderId} />

      <ul className="space-y-2 rounded-xl border border-line p-4 text-sm">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              name={`item_${item.id}`}
              defaultChecked={Boolean(initialChecklist[item.id])}
              className="size-4 rounded border-line-strong"
            />
            <label>{item.label}</label>
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-2 print:hidden">
        <SubmitButton size="sm" variant="secondary">
          Save checklist
        </SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={() => window.print()}>
          <Printer className="size-3.5" /> Print label
        </Button>
      </div>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}
