import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function listAccounts() {
  const supabase = await createClient();

  // RLS lets an admin read every profile; a customer sees only their own row.
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone, is_active, created_at")
    .order("role")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) throw new Error(`Could not load accounts: ${error.message}`);
  return data;
}

export async function listBusinessSettings() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("business_settings")
    .select("key, value, description, updated_at")
    .order("key");

  if (error) throw new Error(`Could not load business settings: ${error.message}`);
  return data;
}

export async function listAuditEvents(limit = 50) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("audit_events")
    .select("id, action, entity_type, entity_id, created_at, profiles ( full_name )")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load the audit trail: ${error.message}`);
  return data;
}

export type AccountRow = Awaited<ReturnType<typeof listAccounts>>[number];
