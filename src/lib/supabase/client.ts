import { createBrowserClient } from "@supabase/ssr";

import { env } from "@/lib/env";
import type { Database } from "./database.types";

// Browser client. Only ever sees the anon/publishable key; RLS is what
// protects the data.
export function createClient() {
  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_CLIENT_KEY,
  );
}
