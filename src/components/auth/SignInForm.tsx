"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import type { FormState } from "@/lib/validation/common";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  next?: string;
  submitLabel?: string;
  footer?: React.ReactNode;
};

export default function SignInForm({ action, next, submitLabel = "Sign in", footer }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}

      <Field
        label="Email"
        htmlFor="email"
        required
        errors={state?.fieldErrors?.email}
      >
        <Input
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        required
        errors={state?.fieldErrors?.password}
      >
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Signing in…" : submitLabel}
      </Button>

      <p className="text-center text-xs text-text-muted">
        <Link href="/forgot-password" className="underline hover:text-text-strong">
          Forgot your password?
        </Link>
      </p>

      {footer}
    </form>
  );
}
