/**
 * Provisions an admin or delivery account.
 *
 * There is no public registration for either role, so this script is the only way
 * one gets created. It uses the service-role key, which must therefore stay out of
 * the browser and out of git.
 *
 *   npm run provision -- --role admin --email ops@annai.test --name "Ops Lead"
 *   npm run provision -- --role delivery --email rider2@annai.test --name "Rider Two" \
 *                        --code RIDER2 --capacity 5
 *
 * Omit --password and a strong one is generated and printed once.
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

type Role = "admin" | "delivery" | "customer";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : undefined;
}

function generatePassword(): string {
  // base64url of 18 bytes: 24 chars, mixed case + digits.
  return randomBytes(18).toString("base64url");
}

const role = (arg("role") ?? "") as Role;
const email = arg("email");
const name = arg("name") ?? null;
const password = arg("password") ?? generatePassword();
const generated = !arg("password");

const code = arg("code");
const vehicle = arg("vehicle") ?? null;
const capacity = Number(arg("capacity") ?? 4);

if (!["admin", "delivery", "customer"].includes(role) || !email) {
  console.error(
    "Usage: npm run provision -- --role <admin|delivery|customer> --email <email> " +
      "[--name <name>] [--password <password>] [--code <RIDER1>] [--vehicle <reg>] [--capacity <n>]",
  );
  process.exit(1);
}

if (role === "delivery" && !code) {
  console.error("A delivery account needs --code (2–12 uppercase letters/digits), e.g. --code RIDER2");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Modern secret key (sb_secret_..., not a JWT) wins when both are set; legacy
// service-role key (JWT) is what the local CLI stack's npm run env:local writes.
const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY) must be set.\n" +
      "Local: npm run db:start && npm run env:local",
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: name ? { full_name: name } : {},
  });

  if (createError || !created.user) {
    console.error(`Could not create the account: ${createError?.message ?? "unknown error"}`);
    process.exit(1);
  }

  const userId = created.user.id;

  // The handle_new_user trigger created the profile as 'customer'. Elevation is a
  // separate, explicitly authorised step — signup metadata can never do it.
  if (role !== "customer") {
    const { error: roleError } = await admin.rpc("admin_set_role", {
      p_profile_id: userId,
      p_role: role,
    });

    if (roleError) {
      console.error(`Account created but the role was not applied: ${roleError.message}`);
      console.error(`Clean up or retry for user id ${userId}.`);
      process.exit(1);
    }
  }

  if (role === "delivery") {
    const { error: riderError } = await admin.rpc("admin_upsert_rider", {
      p_profile_id: userId,
      p_code: code!,
      p_vehicle_number: vehicle,
      p_slot_order_capacity: capacity,
      p_is_active: true,
    });

    if (riderError) {
      console.error(`Account created but the rider record failed: ${riderError.message}`);
      process.exit(1);
    }
  }

  console.log(`\n  Created ${role} account`);
  console.log(`  email:    ${email}`);
  if (generated) {
    console.log(`  password: ${password}   <- shown once, store it now`);
  }
  console.log(`  user id:  ${userId}`);

  if (role === "admin") {
    console.log(
      "\n  Enrol TOTP MFA at first sign-in. Production admin sessions should " +
        "require it — see README · External configuration required.",
    );
  }
  console.log("");
}

void main();
