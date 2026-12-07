import { describe, expect, it } from "vitest";

import { mayProceed } from "../src/proxy";

/**
 * Regression coverage for the fix to the "admin sign-in redirects to the
 * landing page" bug: src/proxy.ts previously treated a missing `app_role`
 * claim (role === null — what every session's JWT carries whenever the
 * custom access token hook did not run for it, e.g. the hook was never
 * activated for a Supabase project's Auth settings) exactly like a *known*
 * wrong role, bouncing a legitimate admin away from /admin before
 * requireAdmin() in src/lib/auth/dal.ts — the actual authorization boundary,
 * which reads the role from `profiles` directly and does not depend on this
 * claim at all — ever got a chance to run.
 */
describe("proxy's mayProceed (route-guard claim check)", () => {
  it("defers (returns true) when the role claim is missing, regardless of which route", () => {
    expect(mayProceed(null, ["admin"])).toBe(true);
    expect(mayProceed(null, ["delivery", "admin"])).toBe(true);
  });

  it("allows a role that is in the allowed list", () => {
    expect(mayProceed("admin", ["admin"])).toBe(true);
    expect(mayProceed("delivery", ["delivery", "admin"])).toBe(true);
    expect(mayProceed("admin", ["delivery", "admin"])).toBe(true);
  });

  it("blocks a known role that is not in the allowed list", () => {
    expect(mayProceed("customer", ["admin"])).toBe(false);
    expect(mayProceed("customer", ["delivery", "admin"])).toBe(false);
    expect(mayProceed("delivery", ["admin"])).toBe(false);
  });
});
