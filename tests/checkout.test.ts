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

describe("reserve_checkout: idempotent replay", () => {
  it("does not deduct stock twice for a retried request", async () => {
    const { productId } = await createTestProduct({ packWeightG: 500, stockG: 5000 });
    const variantId = await variantIdFor(productId);
    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const idempotencyKey = makeIdempotencyKey();
    const payload = {
      p_idempotency_key: idempotencyKey,
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    };

    const first = await user.client.rpc("reserve_checkout", payload);
    expect(first.error).toBeNull();
    expect(first.data.replayed).toBe(false);

    // Same idempotency key, same caller — simulating a client retry after a
    // dropped response.
    const second = await user.client.rpc("reserve_checkout", payload);
    expect(second.error).toBeNull();
    expect(second.data.replayed).toBe(true);
    expect(second.data.reservation_id).toBe(first.data.reservation_id);

    const { rows } = await pool.query(
      `select available_g, reserved_g from public.product_stock where product_id = $1`,
      [productId],
    );
    // Deducted once (500g), not twice.
    expect(rows[0].available_g).toBe(4500);
    expect(rows[0].reserved_g).toBe(500);

    const { rows: reservationRows } = await pool.query(
      `select count(*)::int as count from public.checkout_reservations where idempotency_key = $1`,
      [idempotencyKey],
    );
    expect(reservationRows[0].count).toBe(1);
  });
});

describe("reserve_checkout: shared inventory across pack variants", () => {
  it("draws every variant of a product from the same stock pool", async () => {
    const { productId, variantId: variant500 } = await createTestProduct({
      packWeightG: 500,
      stockG: 3000,
    });

    // A second, larger pack of the SAME product — the spec's "multiple weight
    // variants must consume the same underlying raw inventory" requirement.
    const { rows: variant1kgRows } = await pool.query<{ id: string }>(
      `insert into public.product_variants (product_id, label, pack_weight_g, price_paise)
       values ($1, 'Test 1kg pack', 1000, 18000)
       returning id`,
      [productId],
    );
    const variant1kg = variant1kgRows[0].id;

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [
        { variant_id: variant500, quantity: 1 },
        { variant_id: variant1kg, quantity: 1 },
      ],
    });

    expect(error).toBeNull();
    expect(data.status).toBe("active");

    const { rows } = await pool.query(
      `select available_g, reserved_g from public.product_stock where product_id = $1`,
      [productId],
    );
    // 500g + 1000g = 1500g drawn from the one shared pool.
    expect(rows[0].available_g).toBe(1500);
    expect(rows[0].reserved_g).toBe(1500);
  });
});

describe("reserve_checkout: impossible cutting options", () => {
  it("rejects a cutting option the product does not offer", async () => {
    const { productId, variantId } = await createTestProduct({
      packWeightG: 500,
      stockG: 2000,
      // No allowedCuttingOptionId — this product offers no cuts at all, so any
      // cutting_option_id on an item is impossible for it.
    });
    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [
        {
          variant_id: variantId,
          quantity: 1,
          cutting_option_id: SEEDED.cuttingOptionWholeId,
        },
      ],
    });

    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/cutting option/i);

    // No partial reservation or stock movement should have been left behind.
    const { rows } = await pool.query(
      `select available_g from public.product_stock where product_id = $1`,
      [productId],
    );
    expect(rows[0].available_g).toBe(2000);
  });

  it("accepts a cutting option the product does offer", async () => {
    const { productId, variantId } = await createTestProduct({
      packWeightG: 500,
      stockG: 2000,
      allowedCuttingOptionId: SEEDED.cuttingOptionWholeId,
    });
    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [
        {
          variant_id: variantId,
          quantity: 1,
          cutting_option_id: SEEDED.cuttingOptionWholeId,
        },
      ],
    });

    expect(error).toBeNull();
    expect(data.status).toBe("active");
    void productId;
  });
});

async function variantIdFor(productId: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `select id from public.product_variants where product_id = $1 limit 1`,
    [productId],
  );
  return rows[0].id;
}
