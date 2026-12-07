"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/admin/ActionForm";
import { Notice } from "@/components/ui/surfaces";
import type { ButtonProps } from "@/components/ui/button";
import type { FormState } from "@/lib/validation/common";

/**
 * Hidden fields plus one visible "reason" textarea and a submit button.
 *
 * Several Phase 3 admin actions (reschedule, write-off, PIN-bypass) require a
 * reason to be recorded — ActionForm's hidden-fields-only shape doesn't fit,
 * so this is its sibling for the one extra visible field those need.
 */
export function ReasonActionForm({
  action,
  fields,
  children,
  placeholder = "Reason",
  variant = "secondary",
  confirm,
  extraField,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields?: Record<string, string>;
  children: React.ReactNode;
  placeholder?: string;
  variant?: ButtonProps["variant"];
  confirm?: string;
  extraField?: { name: string; label: string; type?: string };
}) {
  const [state, formAction] = useActionState(action, undefined);

  return (
    <form
      action={formAction}
      className="flex flex-col gap-2 rounded-lg border border-line-strong bg-surface-sunken p-3"
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {fields &&
        Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}

      <textarea
        name="reason"
        required
        rows={2}
        placeholder={placeholder}
        className="w-full rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-sm focus:border-ink focus:outline-none"
      />

      {extraField && (
        <label className="flex items-center gap-2 text-xs text-text-muted">
          {extraField.label}
          <input
            name={extraField.name}
            type={extraField.type ?? "text"}
            step={extraField.type === "number" ? "0.01" : undefined}
            className="h-8 w-28 rounded-lg border border-line-strong bg-surface px-2 text-sm focus:border-ink focus:outline-none"
          />
        </label>
      )}

      <SubmitButton variant={variant} size="sm" className="self-start">
        {children}
      </SubmitButton>

      {state?.message && <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>}
    </form>
  );
}
