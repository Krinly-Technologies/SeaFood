import { z } from "zod";

// Public environment. Safe on both sides of the network boundary.
//
// Each variable is referenced as a literal `process.env.NEXT_PUBLIC_*` member
// expression because that is what lets Next.js inline the value at build time;
// dynamic indexing would silently produce undefined in the browser.
//
// Supabase ships two generations of this key, and both are accepted here:
//   - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY — the current one (`sb_publishable_...`),
//     an opaque token, NOT a JWT. Use this for any new/hosted project.
//   - NEXT_PUBLIC_SUPABASE_ANON_KEY — the legacy one, a JWT with an embedded
//     `role: "anon"` claim. `npm run env:local` only ever writes this name,
//     because the local Supabase CLI stack still only emits legacy-format
//     keys — so local development keeps working on this name unchanged.
// Nothing in this codebase decodes either key as a JWT (grep confirms it: the
// key is only ever handed, as an opaque string, to @supabase/ssr and
// @supabase/supabase-js, both of which accept either format natively since
// the versions pinned in package.json) — so accepting both names here is a
// pure env-var-naming compatibility shim, not a client behavior change.
const publicEnvSchema = z
  .object({
    NEXT_PUBLIC_SUPABASE_URL: z.url({ error: "Must be a full URL, e.g. http://127.0.0.1:54421" }),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
      .string()
      .min(20, { error: "Looks too short to be a Supabase publishable key" })
      .optional(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z
      .string()
      .min(20, { error: "Looks too short to be a Supabase anon key" })
      .optional(),
    NEXT_PUBLIC_SITE_URL: z.url({ error: "Must be a full URL, e.g. http://127.0.0.1:3000" }),
  })
  .refine(
    (v) => Boolean(v.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? v.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    {
      error:
        "Set either NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (hosted projects) or " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY (local CLI stack)",
      path: ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"],
    },
  );

const parsed = publicEnvSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");

  throw new Error(
    `Invalid or missing public environment variables:\n${details}\n\n` +
      `Copy .env.example to .env.local, then run: npm run db:start && npm run env:local`,
  );
}

// The key the app actually uses — modern name wins when both are set.
const supabaseClientKey =
  parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? parsed.data.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const env = {
  NEXT_PUBLIC_SUPABASE_URL: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SITE_URL: parsed.data.NEXT_PUBLIC_SITE_URL,
  /** Resolved client-side Supabase key — publishable (modern) or anon (legacy). */
  NEXT_PUBLIC_SUPABASE_CLIENT_KEY: supabaseClientKey,
};
