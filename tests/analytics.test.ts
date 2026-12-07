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

describe("v_admin_product_performance: real revenue and FIFO cost of goods sold", () => {
  it("computes revenue and COGS from an actual confirmed order", async () => {
    // ₹100/kg procurement cost, sold at ₹400 (40000 paise) per 500g pack.
    const { productId, variantId } = await createTestProduct({
      packWeightG: 500,
      stockG: 0,
      priceAisePerPack: 40_000,
    });
    await pool.query(
      `select public.receive_inventory($1, 2000, 10000, 'Test fixture', null, null, 'cost fixture')`,
      [productId],
    );

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error: reserveError, data: reserveData } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 2 }],
    });
    expect(reserveError).toBeNull();

    const { error: confirmError } = await user.client.rpc("confirm_reservation", {
      p_reservation_id: reserveData.reservation_id,
      p_recipient_name: "Test Customer",
      p_recipient_phone: "+919999999999",
      p_mark_paid: true,
    });
    expect(confirmError).toBeNull();

    const { rows } = await pool.query(
      `select revenue_paise, cogs_paise, gross_profit_paise, qty_sold
       from public.v_admin_product_performance where product_id = $1`,
      [productId],
    );

    // Revenue: 2 x 40000 = 80000 paise.
    expect(Number(rows[0].revenue_paise)).toBe(80000);
    expect(Number(rows[0].qty_sold)).toBe(2);
    // COGS: 2 packs x 500g = 1000g = 1kg, at 10000 paise/kg = 10000 paise.
    expect(Number(rows[0].cogs_paise)).toBe(10000);
    expect(Number(rows[0].gross_profit_paise)).toBe(70000);
  });

  it("excludes a cancelled order from revenue and COGS", async () => {
    const { productId, variantId } = await createTestProduct({
      packWeightG: 500,
      stockG: 0,
      priceAisePerPack: 40_000,
    });
    await pool.query(
      `select public.receive_inventory($1, 2000, 10000, 'Test fixture', null, null, 'cost fixture')`,
      [productId],
    );

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { data: reserveData } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    });
    await user.client.rpc("confirm_reservation", {
      p_reservation_id: reserveData.reservation_id,
      p_recipient_name: "Test Customer",
      p_recipient_phone: "+919999999999",
      p_mark_paid: true,
    });

    await pool.query(
      `update public.orders set status = 'cancelled' where id = (
         select order_id from public.checkout_reservations where id = $1
       )`,
      [reserveData.reservation_id],
    );

    const { rows } = await pool.query(
      `select revenue_paise from public.v_admin_product_performance where product_id = $1`,
      [productId],
    );
    expect(rows).toHaveLength(0);
  });

  it("tracks wastage cost from the same real batch cost", async () => {
    const { productId } = await createTestProduct({ packWeightG: 500, stockG: 0 });
    await pool.query(
      `select public.receive_inventory($1, 2000, 20000, 'Test fixture', null, null, 'cost fixture')`,
      [productId],
    );

    await pool.query(`select public.record_wastage($1, 500, 'Spoiled')`, [productId]);

    const { rows } = await pool.query(
      `select wasted_g, wastage_cost_paise from public.v_admin_product_performance
       where product_id = $1`,
      [productId],
    );
    expect(Number(rows[0].wasted_g)).toBe(500);
    // 500g at 20000 paise/kg = 10000 paise.
    expect(Number(rows[0].wastage_cost_paise)).toBe(10000);
  });
});
