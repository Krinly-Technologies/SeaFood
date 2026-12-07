import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createEphemeralCustomers,
  createTestProduct,
  createTestSlot,
  deleteEphemeralCustomers,
  makeIdempotencyKey,
  pool,
  SEEDED,
} from "./helpers";

let cleanupUsers: { userId: string }[] = [];

afterEach(async () => {
  await deleteEphemeralCustomers(cleanupUsers);
  cleanupUsers = [];
});

afterAll(async () => {
  await pool.end();
});

async function placeOrder(
  client: Awaited<ReturnType<typeof createEphemeralCustomers>>[number]["client"],
  items: { variant_id: string; quantity: number }[],
) {
  const slotId = await createTestSlot();
  const { error: reserveError, data: reserveData } = await client.rpc("reserve_checkout", {
    p_idempotency_key: makeIdempotencyKey(),
    p_slot_id: slotId,
    p_zone_id: SEEDED.zoneCentralId,
    p_items: items,
  });
  if (reserveError) throw reserveError;

  const { error: confirmError } = await client.rpc("confirm_reservation", {
    p_reservation_id: reserveData.reservation_id,
    p_recipient_name: "Test Customer",
    p_recipient_phone: "+919999999999",
    p_mark_paid: true,
  });
  if (confirmError) throw confirmError;
}

describe("get_frequently_bought_with: real co-purchase data", () => {
  it("surfaces a product that was actually ordered alongside it", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 5000 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const unrelated = await createTestProduct({ packWeightG: 400, stockG: 2000 });

    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    await placeOrder(user.client, [
      { variant_id: fish.variantId, quantity: 1 },
      { variant_id: prawns.variantId, quantity: 1 },
    ]);

    const { rows } = await pool.query(
      `select product_id, co_purchase_count::int as co_purchase_count
       from public.get_frequently_bought_with($1, 4)`,
      [fish.productId],
    );

    expect(rows.map((r) => r.product_id)).toContain(prawns.productId);
    expect(rows.map((r) => r.product_id)).not.toContain(unrelated.productId);
    expect(rows.find((r) => r.product_id === prawns.productId)!.co_purchase_count).toBe(1);
  });

  it("returns nothing for a product that has never shared an order", async () => {
    const lonely = await createTestProduct({ packWeightG: 500, stockG: 5000 });

    const { rows } = await pool.query(
      `select product_id from public.get_frequently_bought_with($1, 4)`,
      [lonely.productId],
    );

    expect(rows).toHaveLength(0);
  });
});
