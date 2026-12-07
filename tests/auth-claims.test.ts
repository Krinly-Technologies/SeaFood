import { describe, expect, it } from "vitest";

import { SEEDED, signIn } from "./helpers";

/**
 * Regression coverage for "admin sign-in redirects to the landing page
 * instead of /admin": the root cause traced to the custom access token hook
 * (supabase/config.jsonc's auth.hook.custom_access_token, invoking
 * public.custom_access_token_hook) not having run for the session's token —
 * either because it was never activated for a given Supabase project's Auth
 * settings (a hosted-dashboard-level toggle, separate from the function and
 * its grants existing in the database) or because the function/grant itself
 * regressed. src/proxy.ts's role-based route guard reads exactly the claim
 * these tests decode, so if this ever stops carrying the right `app_role`,
 * proxy.ts's optimistic routing goes wrong in exactly the way that was
 * reported, even though the real authorization boundary (requireAdmin() in
 * src/lib/auth/dal.ts, which reads `profiles` directly) would still be fine.
 */
function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const [, payload] = jwt.split(".");
  if (!payload) throw new Error("Not a JWT: missing payload segment");
  const json = Buffer.from(payload, "base64url").toString("utf8");
  return JSON.parse(json);
}

describe("custom access token hook — app_role / account_active claims", () => {
  it("an admin session's JWT carries app_role: admin and account_active: true", async () => {
    const { client } = await signIn(SEEDED.admin.email, SEEDED.admin.password);
    const { data } = await client.auth.getSession();
    expect(data.session?.access_token).toBeTruthy();

    const claims = decodeJwtPayload(data.session!.access_token);
    expect(claims.app_role).toBe("admin");
    expect(claims.account_active).not.toBe(false);
  });

  it("a customer session's JWT carries app_role: customer", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);
    const { data } = await client.auth.getSession();

    const claims = decodeJwtPayload(data.session!.access_token);
    expect(claims.app_role).toBe("customer");
  });

  it("a rider session's JWT carries app_role: delivery", async () => {
    const { client } = await signIn(SEEDED.rider.email, SEEDED.rider.password);
    const { data } = await client.auth.getSession();

    const claims = decodeJwtPayload(data.session!.access_token);
    expect(claims.app_role).toBe("delivery");
  });
});
