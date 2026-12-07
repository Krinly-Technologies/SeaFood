"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import { signUp } from "@/lib/auth/actions";

export default function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUp, undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Field label="Your name" htmlFor="fullName" required errors={state?.fieldErrors?.fullName}>
        <Input name="fullName" autoComplete="name" required />
      </Field>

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

      <Field
        label="Phone"
        htmlFor="phone"
        hint="For delivery updates. Optional — you can add it at checkout."
        errors={state?.fieldErrors?.phone}
      >
        <Input name="phone" type="tel" autoComplete="tel" inputMode="tel" />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        hint="At least 10 characters, with upper and lower case letters and a number."
        required
        errors={state?.fieldErrors?.password}
      >
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>

      {state?.message && (
        <Notice tone={state.ok ? "success" : "danger"}>{state.message}</Notice>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
