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
  if (isLoginRoute && signedIn) {
    if (role === "admin") return redirectTo("/admin");
    if (role === "delivery") return redirectTo("/rider");
    return redirectTo("/account");
  }

  if (pathname.startsWith("/admin") && pathname !== ADMIN_LOGIN) {
    if (!signedIn) return redirectTo(ADMIN_LOGIN, true);
    if (role !== "admin") return redirectTo("/");
  }

  if (pathname.startsWith("/rider") && pathname !== RIDER_LOGIN) {
    if (!signedIn) return redirectTo(RIDER_LOGIN, true);
    if (role !== "delivery" && role !== "admin") return redirectTo("/");
  }

  if (pathname.startsWith("/account") && !signedIn) {
    return redirectTo(CUSTOMER_LOGIN, true);
  }

  return response;
}

export const config = {
  // Runs on everything except static assets and the auth callback, which must be
  // able to complete its own cookie exchange untouched.
  matcher: [
    "/((?!_next/static|_next/image|auth/callback|favicon.ico|assets/|.*\\.(?:png|jpe?g|gif|webp|svg|ico|woff2?)$).*)",
  ],
};
