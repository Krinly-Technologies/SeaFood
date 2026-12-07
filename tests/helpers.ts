import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Pool } from "pg";

// Minimal .env.local reader. Avoids pulling `next`'s env loading into the test
// process — these are integration tests against plain Postgres and PostgREST.
function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;

  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match && !(match[1] in process.env)) {
      process.env[match[1]] = match[2];
    }
  }
}

loadEnvLocal();

function need(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Run \`npm run db:start && npm run env:local\` before the integration tests.`,
    );
  }
  return value;
}

export const SUPABASE_URL = need("NEXT_PUBLIC_SUPABASE_URL");
export const ANON_KEY = need("NEXT_PUBLIC_SUPABASE_ANON_KEY");
export const SERVICE_ROLE_KEY = need("SUPABASE_SERVICE_ROLE_KEY");
export const DATABASE_URL = need("DATABASE_URL");

// Raw Postgres connection for fixture setup/teardown and for asserting on rows
// that RLS would otherwise hide (e.g. product_stock from a customer session).
// This is test-only use of superuser access, mirroring a trusted admin script,
// never a pattern the app itself follows.
export const pool = new Pool({ connectionString: DATABASE_URL });

// Service-role client: used only to provision and remove ephemeral auth users
// for concurrency tests. Never used to call business RPCs — those are exercised
// through real signed-in sessions so the tests exercise real authorization.
export const adminAuth: SupabaseClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const SEEDED = {
  admin: { email: "admin@annai.test", password: "DevPassword123" },
  customer: {
    email: "customer@annai.test",
    password: "DevPassword123",
    id: "00000000-0000-4000-a000-000000000002",
  },
  rider: {
    email: "rider@annai.test",
    password: "DevPassword123",
    id: "00000000-0000-4000-a000-000000000003",
  },
  rider2: {
    email: "rider2@annai.test",
    password: "DevPassword123",
    id: "00000000-0000-4000-a000-000000000004",
  },
  rider3: {
    email: "rider3@annai.test",
    password: "DevPassword123",
    id: "00000000-0000-4000-a000-000000000005",
  },
  categoryFishId: "00000000-0000-4000-c000-000000000001",
  cuttingOptionWholeId: "00000000-0000-4000-b000-000000000001",
  zoneCentralId: "00000000-0000-4000-e000-000000000001",
} as const;

export async function signIn(email: string, password: string) {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(`Could not sign in as ${email}: ${error?.message}`);
  }

  return { client, userId: data.user.id };
}

/**
 * Creates `count` throw-away, pre-confirmed customer accounts for concurrency
 * tests that need several independent actors (reserve_checkout's per-customer
 * rate limit means one actor cannot legitimately hold several concurrent
 * reservations, so "N simultaneous shoppers" has to mean N real accounts).
 */
export async function createEphemeralCustomers(count: number) {
  const created: { client: SupabaseClient; userId: string; email: string }[] = [];

  for (let i = 0; i < count; i += 1) {
    const email = `zz-test-${randomUUID()}@annai.test`;
    const password = "DevPassword123";

    const { data, error } = await adminAuth.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error || !data.user) {
      throw new Error(`Could not create ephemeral test user: ${error?.message}`);
    }

    const { client, userId } = await signIn(email, password);
    created.push({ client, userId, email });
  }

  return created;
}

export async function deleteEphemeralCustomers(users: { userId: string }[]) {
  for (const user of users) {
    await adminAuth.auth.admin.deleteUser(user.userId).catch(() => {});
  }
}

/**
 * A fresh product + variant + stock batch for one test, isolated from seed data
 * and from every other test's fixtures. Named and slugged with a random suffix
 * so parallel test files (if ever enabled) and repeated runs never collide.
 *
 * Synthetic development data: never deleted at teardown because
 * inventory_batches/stock_movements reference products ON DELETE RESTRICT, the
 * same rule that protects real historical records — `npm run db:reset` clears
 * it between sessions.
 */
export async function createTestProduct(opts: {
  packWeightG: number;
  stockG: number;
  priceAisePerPack?: number;
  allowedCuttingOptionId?: string | null;
}) {
  const suffix = randomUUID().slice(0, 8);
  const client = await pool.connect();

  try {
    const productResult = await client.query<{ id: string }>(
      `insert into public.products
         (category_id, slug, name_en, gross_weight_g, is_active, is_available, low_stock_threshold_g)
       values ($1, $2, $3, $4, true, true, 0)
       returning id`,
      [
        SEEDED.categoryFishId,
        `zz-test-${suffix}`,
        `[TEST] Fixture ${suffix}`,
        opts.packWeightG,
      ],
    );
    const productId = productResult.rows[0].id;

    const variantResult = await client.query<{ id: string }>(
      `insert into public.product_variants (product_id, label, pack_weight_g, price_paise)
       values ($1, 'Test pack', $2, $3)
       returning id`,
      // Default is comfortably above the seeded "Central Chennai" zone's
      // min_order_paise (₹300), so a single pack clears checkout on its own and
      // tests don't need to know that number to pass.
      [productId, opts.packWeightG, opts.priceAisePerPack ?? 40_000],
    );
    const variantId = variantResult.rows[0].id;

    if (opts.allowedCuttingOptionId) {
      await client.query(
        `insert into public.product_cutting_options (product_id, cutting_option_id, is_default)
         values ($1, $2, true)`,
        [productId, opts.allowedCuttingOptionId],
      );
    }

    if (opts.stockG > 0) {
      await client.query(
        `select public.receive_inventory($1, $2, 50000, 'Test fixture', null, null, 'Integration test stock')`,
        [productId, opts.stockG],
      );
    }

    return { productId, variantId };
  } finally {
    client.release();
  }
}

/**
 * A delivery slot far enough in the future to clear any cutoff/prep-lead check,
 * on a day the store trades, with a controlled capacity. `capacityOrders`
 * defaults generously high so tests that are not exercising the slot-capacity
 * limit don't trip over it by accident.
 */
/**
 * (slot_date, start_time, end_time) is unique, and every test file runs as its
 * own worker process starting its own counter from zero, so a counter alone
 * collides across files that happen to land on the same future date. Retrying
 * a fresh random window on conflict (23505) is robust to that without the
 * suite's fixtures having to coordinate across processes.
 */
export async function createTestSlot(opts: { capacityOrders?: number } = {}) {
  const client = await pool.connect();
  try {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      // Skip Monday (store_hours seeds it closed) and go far enough ahead that
      // no cutoff or prep-lead window in seed data could have already closed
      // it. Spread across many future days and hours so concurrent test files
      // rarely collide, and simply retry on the rare case they do.
      const date = new Date();
      date.setUTCDate(date.getUTCDate() + 14 + Math.floor(Math.random() * 300));
      if (date.getUTCDay() === 1) date.setUTCDate(date.getUTCDate() + 1);
      const slotDate = date.toISOString().slice(0, 10);

      const hour = 1 + Math.floor(Math.random() * 20);
      const startTime = `${String(hour).padStart(2, "0")}:00`;
      const endTime = `${String(hour + 1).padStart(2, "0")}:00`;

      try {
        const result = await client.query<{ id: string }>(
          `insert into public.delivery_slots
             (slot_date, start_time, end_time, capacity_orders, cutoff_minutes_before_start)
           values ($1, $2, $3, $4, 30)
           returning id`,
          [slotDate, startTime, endTime, opts.capacityOrders ?? 100],
        );
        return result.rows[0].id;
      } catch (error) {
        if ((error as { code?: string }).code !== "23505") throw error;
        // Another test claimed the same window — try a different one.
      }
    }
    throw new Error("Could not allocate a unique test delivery slot after 10 attempts");
  } finally {
    client.release();
  }
}

export function makeIdempotencyKey(): string {
  return `test-${randomUUID()}`;
}
