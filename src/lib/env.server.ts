import "server-only";

import { z } from "zod";

// Server-only environment. The `server-only` import above turns any accidental
// client-side import of this module into a build error rather than a leaked key.
//
// Same two-generation acceptance as src/lib/env.ts, mirrored for the secret
// side: SUPABASE_SECRET_KEY (modern, `sb_secret_...`, opaque — not a JWT) or
// SUPABASE_SERVICE_ROLE_KEY (legacy JWT, `role: "service_role"` claim — the
// only form the local Supabase CLI stack emits, via `npm run env:local`).
// Both are handed to @supabase/supabase-js as an opaque bearer string; nothing
// here parses either as a JWT.
const serverEnvSchema = z
  .object({
    SUPABASE_SECRET_KEY: z
      .string()
      .min(20, { error: "Looks too short to be a Supabase secret key" })
      .optional(),
    SUPABASE_SERVICE_ROLE_KEY: z
      .string()
      .min(20, { error: "Looks too short to be a Supabase service-role key" })
      .optional(),
  })
  .refine((v) => Boolean(v.SUPABASE_SECRET_KEY ?? v.SUPABASE_SERVICE_ROLE_KEY), {
    error: "Set either SUPABASE_SECRET_KEY (hosted projects) or SUPABASE_SERVICE_ROLE_KEY (local CLI stack)",
    path: ["SUPABASE_SECRET_KEY"],
  });

let cached: { key: string } | null = null;

// Lazy: most of the app never touches the service-role/secret key, and
// requiring it at import time would break `next build` for anyone who has
// not set it.
export function serverEnv() {
  if (cached) return cached;

  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY) is required for this operation. " +
        "Run `npm run env:local` for local development, or set it in your host's secrets.",
    );
  }

  cached = { key: parsed.data.SUPABASE_SECRET_KEY ?? parsed.data.SUPABASE_SERVICE_ROLE_KEY! };
  return cached;
}
