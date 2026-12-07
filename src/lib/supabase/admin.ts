import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { env } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import type { Database } from "./database.types";

// Service-role client. BYPASSES ROW LEVEL SECURITY ENTIRELY.
//
// Legitimate uses are narrow: creating admin and rider accounts (there is no
// public registration for either) and administrative account maintenance.
// Everything else — including all admin portal reads and writes — goes through
// the request-scoped client in ./server.ts so that RLS and the SECURITY DEFINER
// function checks still apply.
//
// Never import this from a Client Component, a page, or anything reachable from
// the browser. The `server-only` import makes that a build error.
export function createAdminClient() {
  return createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv().key,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
