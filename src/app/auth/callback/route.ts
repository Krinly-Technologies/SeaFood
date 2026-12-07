import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

// OAuth / magic-link landing point. Exchanges the one-time code for a session,
// then routes by role. Excluded from the Proxy matcher so the cookie exchange
// completes before any role gate runs.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const requestedNext = searchParams.get("next");

  // Never redirect to an absolute or protocol-relative URL from a query param.
  const next =
    requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//")
      ? requestedNext
      : null;

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=exchange_failed`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=account_inactive`);
  }

  if (next) {
    return NextResponse.redirect(`${origin}${next}`);
  }

  const home =
    profile.role === "admin" ? "/admin" : profile.role === "delivery" ? "/rider" : "/account";

  return NextResponse.redirect(`${origin}${home}`);
}
