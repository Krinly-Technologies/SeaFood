import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type AppRole = "admin" | "customer" | "delivery";

export type SessionUser = {
  id: string;
  email: string | null;
  role: AppRole;
  fullName: string | null;
  phone: string | null;
};

// The authorization boundary for the app. Proxy role checks are a routing hint;
// this is the check that counts, because it reads the profiles table rather than
// trusting a JWT claim that may predate a deactivation.
//
// React's cache() dedupes this within a single render pass. Server Actions and
// Route Handlers are not part of a render pass, so each call there re-queries —
// which is the behaviour we want for a mutation.
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();

  // getUser() validates the token against the Auth server rather than decoding
  // a cookie we were handed.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, phone, is_active")
    .eq("id", user.id)
    .maybeSingle();

  // A deactivated account is treated as signed out everywhere.
  if (!profile || !profile.is_active) return null;

  return {
    id: user.id,
    email: user.email ?? null,
    role: profile.role,
    fullName: profile.full_name,
    phone: profile.phone,
  };
});

const LOGIN_BY_ROLE: Record<AppRole, string> = {
  admin: "/admin/login",
  delivery: "/rider/login",
  customer: "/login",
};

export async function requireUser(loginPath = "/login"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(loginPath);
  return user;
}

export async function requireRole(
  role: AppRole,
  loginPath = LOGIN_BY_ROLE[role],
): Promise<SessionUser> {
  const user = await getSessionUser();

  if (!user) redirect(loginPath);

  if (user.role !== role) {
    // Not "render nothing" — an actual redirect, so nested segments and any
    // Server Actions underneath never run.
    redirect("/");
  }

  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  return requireRole("admin");
}
