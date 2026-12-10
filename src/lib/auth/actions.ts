"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { toFormState, type FormState } from "@/lib/validation/common";
import {
  requestPasswordResetSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
} from "@/lib/validation/auth";
import type { AppRole } from "./dal";

const HOME_BY_ROLE: Record<AppRole, string> = {
  admin: "/admin",
  delivery: "/rider",
  customer: "/account",
};

// Deliberately vague: distinguishing "no such account" from "wrong password"
// hands an attacker a user-enumeration oracle.
const BAD_CREDENTIALS = "Those details do not match an active account.";

// `next` comes from a query string, so it must not be able to send a user to
// another origin.
function safeNext(next: string | undefined, fallback: string) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  return next;
}

/**
 * Signs a user in and confirms they belong to the portal they used.
 *
 * `expectedRole` is why each portal has its own login route: an admin signing in
 * at the customer page, or vice versa, is rejected here rather than being let in
 * and then bounced by Proxy.
 */
export async function signIn(
  expectedRole: AppRole | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
  });

  if (!parsed.success) return toFormState(parsed.error);

  const { email, password, next } = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) {
    return { ok: false, message: BAD_CREDENTIALS };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return {
      ok: false,
      message: "This account has been deactivated. Contact the store for help.",
    };
  }

  if (expectedRole && profile.role !== expectedRole) {
    // Drop the session: it was created for the wrong portal.
    await supabase.auth.signOut();
    return { ok: false, message: BAD_CREDENTIALS };
  }

  revalidatePath("/", "layout");
  redirect(safeNext(next, HOME_BY_ROLE[profile.role]));
}

// Thin per-portal wrappers. Each login route passes one of these to the shared
// form, which keeps the expected role on the server rather than in a form field
// the browser could tamper with.
export async function signInAsAdmin(state: FormState, formData: FormData) {
  return signIn("admin", state, formData);
}

export async function signInAsRider(state: FormState, formData: FormData) {
  return signIn("delivery", state, formData);
}

export async function signInAsCustomer(state: FormState, formData: FormData) {
  return signIn("customer", state, formData);
}

export async function signUp(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    phone: formData.get("phone"),
  });

  if (!parsed.success) return toFormState(parsed.error);

  const { fullName, email, password, phone } = parsed.data;
  const supabase = await createClient();

  // The role is NOT passed here. handle_new_user() always creates a customer
  // profile; metadata cannot grant privileges.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, phone: phone ?? null },
      emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
    },
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  // With email confirmations on, there is no session yet.
  if (!data.session) {
    return {
      ok: true,
      message: "Check your email to confirm your address, then sign in.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/account");
}

// `next` lets a caller send the user somewhere useful afterwards — checkout's
// "signed in with the wrong account" notice uses it to go straight to the
// customer login and back to checkout. Same open-redirect guard as signIn.
export async function signOut(next?: string): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect(safeNext(next, "/"));
}

export async function requestPasswordReset(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = requestPasswordResetSchema.safeParse({ email: formData.get("email") });

  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/account/password`,
  });

  // Always the same answer, whether or not the address exists.
  return {
    ok: true,
    message: "If that address has an account, a reset link is on its way.",
  };
}

export async function updatePassword(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) return toFormState(parsed.error);

  const supabase = await createClient();

  // Requires the recovery session established by /auth/confirm.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "This reset link has expired. Request a new one." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    return { ok: false, message: error.message };
  }

  return { ok: true, message: "Password updated. You can use it next time you sign in." };
}
