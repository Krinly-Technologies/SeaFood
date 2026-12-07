"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { Button, type ButtonProps } from "@/components/ui/button";
import { Notice } from "@/components/ui/surfaces";
import type { FormState } from "@/lib/validation/common";

export function SubmitButton({
  children,
  pendingLabel,
  ...props
}: ButtonProps & { pendingLabel?: string }) {
  // Reads the pending state of the enclosing <form>, so a form can have several
  // submit buttons without threading state through props.
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending ? (pendingLabel ?? "Saving…") : children}
    </Button>
  );
}

/**
 * Small single-purpose form: hidden inputs plus one button.
 *
 * Used for the toggles and row actions where there are no per-field errors to
 * report. Entity forms with validation have their own components so they can
 * place messages next to the offending field.
 */
export function ActionForm({
  action,
  fields,
  children,
  variant = "secondary",
  size = "sm",
  pendingLabel,
  confirm,
  className,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields?: Record<string, string>;
  children: React.ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  pendingLabel?: string;
  confirm?: string;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) {
          event.preventDefault();
        }
      }}
    >
      {fields &&
        Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}

      <SubmitButton variant={variant} size={size} pendingLabel={pendingLabel}>
        {children}
      </SubmitButton>

      {state?.message && (
        <span className="mt-1 block">
          <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
        </span>
      )}
    </form>
  );
}
