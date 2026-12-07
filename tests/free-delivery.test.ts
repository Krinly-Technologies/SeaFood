import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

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

beforeEach(async () => {
  await pool.query(
    `update public.business_settings set value = 'null'::jsonb
     where key = 'free_delivery_threshold_paise'`,
  );
});

afterEach(async () => {
  await deleteEphemeralCustomers(cleanupUsers);
  cleanupUsers = [];
  await pool.query(
    `update public.business_settings set value = 'null'::jsonb
     where key = 'free_delivery_threshold_paise'`,
  );
});

afterAll(async () => {
  await pool.end();
});

describe("reserve_checkout: free-delivery threshold", () => {
  it("charges the zone's normal delivery fee when disabled (default)", async () => {
    const { variantId } = await createTestProduct({ packWeightG: 500, stockG: 5000 });
    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { rows: zoneRows } = await pool.query(
      `select delivery_fee_paise from public.delivery_zones where id = $1`,
      [SEEDED.zoneCentralId],
    );
    const zoneFee = zoneRows[0].delivery_fee_paise;

    const { error, data: result } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    });

    expect(error).toBeNull();
    expect(result.delivery_fee_paise).toBe(zoneFee);
  });

  it("waives the delivery fee once the subtotal clears the configured threshold", async () => {
    const { variantId } = await createTestProduct({
      packWeightG: 500,
      stockG: 5000,
      priceAisePerPack: 40_000,
    });
    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    // Threshold set below the cart's subtotal (40000 paise for 1 pack).
    await pool.query(
      `update public.business_settings set value = '30000'::jsonb
       where key = 'free_delivery_threshold_paise'`,
    );

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    });

    expect(error).toBeNull();
    expect(data.delivery_fee_paise).toBe(0);
    expect(data.total_paise).toBe(data.subtotal_paise);
  });

  it("still charges the fee when the subtotal falls short of the threshold", async () => {
    const { variantId } = await createTestProduct({
      packWeightG: 500,
      stockG: 5000,
      priceAisePerPack: 40_000,
    });
    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    await pool.query(
      `update public.business_settings set value = '100000'::jsonb
       where key = 'free_delivery_threshold_paise'`,
    );

    const { rows: zoneRows } = await pool.query(
      `select delivery_fee_paise from public.delivery_zones where id = $1`,
      [SEEDED.zoneCentralId],
    );
    const zoneFee = zoneRows[0].delivery_fee_paise;

    const { error, data: result } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    });

    expect(error).toBeNull();
    expect(result.delivery_fee_paise).toBe(zoneFee);
  });

  it("exposes the configured threshold through the public RPC", async () => {
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    await pool.query(
      `update public.business_settings set value = '50000'::jsonb
       where key = 'free_delivery_threshold_paise'`,
    );

    const { error, data } = await user.client.rpc("get_free_delivery_threshold");
    expect(error).toBeNull();
    expect(data).toBe(50000);
  });

  it("returns null from the public RPC when disabled", async () => {
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("get_free_delivery_threshold");
    expect(error).toBeNull();
    expect(data).toBeNull();
  });
});
