import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";

// Next.js 16 renamed Middleware to Proxy. Same mechanics, same single-file-at-the-
// -app-level convention.
//
// Two jobs here, and deliberately nothing more:
//
//   1. Refresh the Supabase session so Server Components get a live token.
//      Server Components cannot write cookies, so this is the only place the
//      refreshed token can be persisted.
//
//   2. Optimistic role routing — send a customer who opens /admin somewhere
//      useful instead of rendering a shell they cannot use.
//
// This is NOT the authorization boundary. Role claims come from the JWT, which a
// deactivated-but-not-yet-expired session would still carry. Real enforcement is
// requireRole() in src/lib/auth/dal.ts (reads the profiles table) plus RLS and the
// SECURITY DEFINER function checks. Never add a rule here and call a route protected.

const ADMIN_LOGIN = "/admin/login";
const RIDER_LOGIN = "/rider/login";
const CUSTOMER_LOGIN = "/login";

// A null role means the JWT carries no `app_role` claim at all — most likely
// because the custom access token hook (supabase/config.jsonc's
// auth.hook.custom_access_token, which must *also* be activated for the
// hosted project's own Auth settings — `supabase db push` never does this)
// did not run for this session's token, not because the signed-in user truly
// lacks the role. Proxy is explicitly NOT the authorization boundary (see
// the header comment above): requireRole()/requireAdmin() in
// src/lib/auth/dal.ts re-read the real role from `profiles` on every request
// and enforce it regardless of any claim here. So an unknown claim must
// defer to that real check rather than fail closed — otherwise a missing or
// disabled hook blocks every legitimate admin at the edge before the
// authoritative check ever runs, which is exactly the "admin sign-in
// redirects to the landing page" failure this guards against. A *known*,
// different role (e.g. "customer") still gets redirected here, same as
// before: that is a real signal, not a missing one.
export function mayProceed(role: string | null, allowedRoles: readonly string[]): boolean {
  return role === null || allowedRoles.includes(role);
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_CLIENT_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Verifies the JWT and returns its claims, including the app_role and
  // account_active added by the custom access token hook.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims ?? null;

  const role = typeof claims?.app_role === "string" ? claims.app_role : null;
  const accountActive = claims?.account_active !== false;
  const signedIn = Boolean(claims?.sub) && accountActive;

  const { pathname } = request.nextUrl;

  const redirectTo = (path: string, carryNext = false) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    if (carryNext) {
      url.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(url);
  };

  const isLoginRoute =
    pathname === ADMIN_LOGIN || pathname === RIDER_LOGIN || pathname === CUSTOMER_LOGIN;

  // Already signed in and looking at a login page — go where they belong.
  // role === null here is deliberately a no-op (falls through to render the
  // requested login page) rather than a guess — see mayProceed's comment.
  if (isLoginRoute && signedIn) {
    if (role === "admin") return redirectTo("/admin");
    if (role === "delivery") return redirectTo("/rider");
    if (role === "customer") return redirectTo("/account");
  }

  if (pathname.startsWith("/admin") && pathname !== ADMIN_LOGIN) {
    if (!signedIn) return redirectTo(ADMIN_LOGIN, true);
    if (!mayProceed(role, ["admin"])) return redirectTo("/");
  }

  if (pathname.startsWith("/rider") && pathname !== RIDER_LOGIN) {
    if (!signedIn) return redirectTo(RIDER_LOGIN, true);
    if (!mayProceed(role, ["delivery", "admin"])) return redirectTo("/");
  }

  if (pathname.startsWith("/account") && !signedIn) {
    return redirectTo(CUSTOMER_LOGIN, true);
  }

  return response;
}

export const config = {
  // Runs on everything except static assets and the auth callback, which must be
  // able to complete its own cookie exchange untouched. The service worker,
  // manifests, robots.txt and sitemap.xml are skipped too: none of them reads
  // a session, and /sw.js in particular is re-fetched by every page load, so
  // running a Supabase session check in front of it was pure added latency.
  matcher: [
    "/((?!_next/static|_next/image|auth/callback|favicon.ico|assets/|sw\\.js$|manifest\\.json$|manifest\\.webmanifest$|robots\\.txt$|sitemap\\.xml$|.*\\.(?:png|jpe?g|gif|webp|svg|ico|woff2?)$).*)",
  ],
};
