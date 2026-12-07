"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Input } from "@/components/ui/field";
import { saveBusinessSetting } from "@/lib/actions/settings";

/**
 * One editable business setting.
 *
 * Each row is its own form so a save touches a single key and the rest of the
 * table is never resubmitted. The key is fixed — settings are created by
 * migration, not by the UI, so a typo cannot invent a key the code never reads.
 */
export function BusinessSettingRow({
  settingKey,
  value,
}: {
  settingKey: string;
  value: string;
}) {
  const [state, formAction] = useActionState(saveBusinessSetting, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="key" value={settingKey} />

      <label className="sr-only" htmlFor={`setting-${settingKey}`}>
        {settingKey}
      </label>
      <Input
        id={`setting-${settingKey}`}
        name="value"
        defaultValue={value}
        className="h-8 w-44 py-1 font-mono text-xs"
      />

      <SubmitButton variant="ghost" size="sm" pendingLabel="…">
        Save
      </SubmitButton>

      {state?.message && (
        <span
          role="status"
          className={`text-xs font-medium ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </span>
      )}
    </form>
  );
}
