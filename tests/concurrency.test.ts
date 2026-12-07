import { afterAll, describe, expect, it } from "vitest";

import {
  createEphemeralCustomers,
  createTestProduct,
  createTestSlot,
  deleteEphemeralCustomers,
  makeIdempotencyKey,
  pool,
  SEEDED,
} from "./helpers";

// These are the two correctness guarantees the spec calls out explicitly:
// "Simultaneous reservation tests cannot oversell inventory or overbook slots."
// Both fire real concurrent requests at the real local Postgres instance — the
// CHECK constraints on product_stock and delivery_slots are the actual backstop
// being tested, not application-level bookkeeping.

describe("concurrent checkout: inventory oversell", () => {
  it("lets only as many reservations through as stock allows", async () => {
    const packWeightG = 500;
    const stockG = 1000; // exactly two packs available
    const shoppers = 5;

    const { productId } = await createTestProduct({ packWeightG, stockG });
    const variantId = await variantIdFor(productId);
    const slotId = await createTestSlot();
    const users = await createEphemeralCustomers(shoppers);

    try {
      const results = await Promise.all(
        users.map((user) =>
          user.client.rpc("reserve_checkout", {
            p_idempotency_key: makeIdempotencyKey(),
            p_slot_id: slotId,
            p_zone_id: SEEDED.zoneCentralId,
            p_items: [{ variant_id: variantId, quantity: 1 }],
          }),
        ),
      );

      const succeeded = results.filter((r) => !r.error);
      const failed = results.filter((r) => r.error);

      // Exactly 2 of the 5 concurrent attempts can be satisfied by 1000g of stock
      // at 500g per pack — never more, and (for this assertion) never fewer,
      // since inventory was sized to guarantee no contention beyond stock itself.
      expect(succeeded).toHaveLength(2);
      expect(failed).toHaveLength(3);

      for (const failure of failed) {
        expect(failure.error!.message).toMatch(/left|available|stock/i);
      }

      const { rows } = await pool.query(
        `select available_g, reserved_g from public.product_stock where product_id = $1`,
        [productId],
      );
      expect(rows[0].available_g).toBe(0);
      expect(rows[0].reserved_g).toBe(1000);
    } finally {
      await deleteEphemeralCustomers(users);
    }
  });
});

describe("concurrent checkout: slot overbooking", () => {
  it("lets only as many reservations through as slot capacity allows", async () => {
    const packWeightG = 500;
    const capacityOrders = 2;
    const shoppers = 5;

    // Stock is deliberately generous here: the slot, not the warehouse, is the
    // constraint under test.
    const { productId } = await createTestProduct({ packWeightG, stockG: 100_000 });
    const variantId = await variantIdFor(productId);
    const slotId = await createTestSlot({ capacityOrders });
    const users = await createEphemeralCustomers(shoppers);

    try {
      const results = await Promise.all(
        users.map((user) =>
          user.client.rpc("reserve_checkout", {
            p_idempotency_key: makeIdempotencyKey(),
            p_slot_id: slotId,
            p_zone_id: SEEDED.zoneCentralId,
            p_items: [{ variant_id: variantId, quantity: 1 }],
          }),
        ),
      );

      const succeeded = results.filter((r) => !r.error);
      const failed = results.filter((r) => r.error);

      expect(succeeded).toHaveLength(capacityOrders);
      expect(failed).toHaveLength(shoppers - capacityOrders);

      for (const failure of failed) {
        expect(failure.error!.message).toMatch(/booked|slot/i);
      }

      const { rows } = await pool.query(
        `select reserved_count, booked_count, capacity_orders
           from public.delivery_slots where id = $1`,
        [slotId],
      );
      expect(rows[0].reserved_count).toBe(capacityOrders);
      expect(rows[0].reserved_count + rows[0].booked_count).toBeLessThanOrEqual(
        rows[0].capacity_orders,
      );
    } finally {
      await deleteEphemeralCustomers(users);
    }
  });
});

async function variantIdFor(productId: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `select id from public.product_variants where product_id = $1 limit 1`,
    [productId],
  );
  return rows[0].id;
}

afterAll(async () => {
  await pool.end();
});
