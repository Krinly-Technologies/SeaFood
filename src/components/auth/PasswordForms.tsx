"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import { requestPasswordReset, updatePassword } from "@/lib/auth/actions";

export function RequestResetForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Field label="Email" htmlFor="email" required errors={state?.fieldErrors?.email}>
        <Input
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, formAction, pending] = useActionState(updatePassword, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Field
        label="New password"
        htmlFor="password"
        hint="At least 10 characters, with upper and lower case letters and a number."
        required
        errors={state?.fieldErrors?.password}
      >
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>

      <Field
        label="Confirm new password"
        htmlFor="confirmPassword"
        required
        errors={state?.fieldErrors?.confirmPassword}
      >
        <Input name="confirmPassword" type="password" autoComplete="new-password" required />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Update password"}
      </Button>
    </form>
  );
}
