import { randomUUID } from "node:crypto";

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

async function createTestCombo(components: { productId: string; packWeightG: number }[]) {
  const suffix = randomUUID().slice(0, 8);
  const client = await pool.connect();
  try {
    const comboResult = await client.query<{ id: string }>(
      `insert into public.products
         (category_id, slug, name_en, is_active, is_available, is_combo, low_stock_threshold_g)
       values ($1, $2, $3, true, true, true, 0)
       returning id`,
      [SEEDED.categoryFishId, `zz-test-combo-${suffix}`, `[TEST] Combo ${suffix}`],
    );
    const comboProductId = comboResult.rows[0].id;

    // The combo variant's pack_weight_g must equal the sum of its components'
    // weights — order_items_consumed_consistent requires consumed_g (summed
    // across components) to equal pack_weight_g * quantity. See
    // reserve_checkout's defensive check in 20261206000300_functions_combos.sql.
    const totalWeightG = components.reduce((sum, c) => sum + c.packWeightG, 0);
    const variantResult = await client.query<{ id: string }>(
      `insert into public.product_variants (product_id, label, pack_weight_g, price_paise)
       values ($1, 'Combo pack', $2, 50000)
       returning id`,
      [comboProductId, totalWeightG],
    );
    const comboVariantId = variantResult.rows[0].id;

    for (const c of components) {
      await client.query(
        `insert into public.combo_items (combo_product_id, component_product_id, component_pack_weight_g)
         values ($1, $2, $3)`,
        [comboProductId, c.productId, c.packWeightG],
      );
    }

    return { comboProductId, comboVariantId };
  } finally {
    client.release();
  }
}

describe("v_variant_availability: combo sellability", () => {
  it("derives sellable packs from the binding component, not the combo's own stock", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 1200 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const { rows } = await pool.query(
      `select packs_available, is_sellable from public.v_variant_availability
       where variant_id = $1`,
      [comboVariantId],
    );
    // Fish allows floor(1200/500)=2 combo units; prawns allow floor(3000/300)=10.
    // The binding (lower) component wins.
    expect(rows[0].packs_available).toBe(2);
    expect(rows[0].is_sellable).toBe(true);
  });

  it("is not sellable once any component runs out", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 0 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const { rows } = await pool.query(
      `select packs_available, is_sellable from public.v_variant_availability
       where variant_id = $1`,
      [comboVariantId],
    );
    expect(rows[0].packs_available).toBe(0);
    expect(rows[0].is_sellable).toBe(false);
  });
});

describe("reserve_checkout: combo component stock deduction", () => {
  it("draws stock from each real component, not from the combo's own (unused) row", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 5000 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboProductId, comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: comboVariantId, quantity: 2 }],
    });

    expect(error).toBeNull();
    expect(data.status).toBe("active");

    const { rows } = await pool.query(
      `select product_id, available_g, reserved_g from public.product_stock
       where product_id in ($1, $2, $3) order by product_id`,
      [fish.productId, prawns.productId, comboProductId],
    );
    const byId = Object.fromEntries(rows.map((r) => [r.product_id, r]));

    // 2 combo units x 500g fish = 1000g drawn from the fish's own pool.
    expect(byId[fish.productId].available_g).toBe(4000);
    expect(byId[fish.productId].reserved_g).toBe(1000);
    // 2 combo units x 300g prawns = 600g drawn from the prawns' own pool.
    expect(byId[prawns.productId].available_g).toBe(2400);
    expect(byId[prawns.productId].reserved_g).toBe(600);
    // The combo product's own stock row is never touched.
    expect(byId[comboProductId].available_g).toBe(0);
    expect(byId[comboProductId].reserved_g).toBe(0);

    const { rows: ledgerRows } = await pool.query(
      `select crc.component_product_id, crc.reserved_g
       from public.checkout_reservation_combo_components crc
       join public.checkout_reservation_items ri on ri.id = crc.reservation_item_id
       where ri.reservation_id = $1
       order by component_product_id`,
      [data.reservation_id],
    );
    expect(ledgerRows).toHaveLength(2);
  });

  it("rejects the combo when a component is out of stock", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 400 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: comboVariantId, quantity: 1 }],
    });

    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/left/i);

    const { rows } = await pool.query(
      `select available_g from public.product_stock where product_id = $1`,
      [prawns.productId],
    );
    // The prawns deduction must not have gone through even though they had
    // enough stock — the whole reservation rolls back together.
    expect(rows[0].available_g).toBe(3000);
  });

  it("aggregates a product ordered both inside a combo and directly into one lock", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 2000, priceAisePerPack: 40_000 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [
        { variant_id: comboVariantId, quantity: 1 },
        { variant_id: fish.variantId, quantity: 1 },
      ],
    });

    expect(error).toBeNull();
    expect(data.status).toBe("active");

    const { rows } = await pool.query(
      `select available_g, reserved_g from public.product_stock where product_id = $1`,
      [fish.productId],
    );
    // 500g from the combo + 500g bought directly = 1000g total.
    expect(rows[0].available_g).toBe(1000);
    expect(rows[0].reserved_g).toBe(1000);
  });

  it("releases combo component stock on cancellation", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 2000 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: comboVariantId, quantity: 1 }],
    });
    expect(error).toBeNull();

    const release = await user.client.rpc("release_reservation", {
      p_reservation_id: data.reservation_id,
    });
    expect(release.error).toBeNull();
    expect(release.data).toBe(true);

    const { rows } = await pool.query(
      `select product_id, available_g, reserved_g from public.product_stock
       where product_id in ($1, $2) order by product_id`,
      [fish.productId, prawns.productId],
    );
    expect(rows[0].available_g + rows[1].available_g).toBe(5000);
    expect(rows[0].reserved_g).toBe(0);
    expect(rows[1].reserved_g).toBe(0);
  });

  it("confirms a combo order, moving component stock from reserved to sold", async () => {
    const fish = await createTestProduct({ packWeightG: 500, stockG: 2000 });
    const prawns = await createTestProduct({ packWeightG: 300, stockG: 3000 });
    const { comboProductId, comboVariantId } = await createTestCombo([
      { productId: fish.productId, packWeightG: 500 },
      { productId: prawns.productId, packWeightG: 300 },
    ]);

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error: reserveError, data: reserveData } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: comboVariantId, quantity: 1 }],
    });
    expect(reserveError).toBeNull();

    const { error: confirmError, data: confirmData } = await user.client.rpc(
      "confirm_reservation",
      {
        p_reservation_id: reserveData.reservation_id,
        p_recipient_name: "Test Customer",
        p_recipient_phone: "+919999999999",
        p_mark_paid: true,
      },
    );
    expect(confirmError).toBeNull();
    expect(confirmData.order_id).toBeTruthy();

    const { rows: stockRows } = await pool.query(
      `select product_id, reserved_g, sold_g from public.product_stock
       where product_id in ($1, $2) order by product_id`,
      [fish.productId, prawns.productId],
    );
    for (const row of stockRows) {
      expect(row.reserved_g).toBe(0);
    }
    expect(stockRows.find((r) => r.product_id === fish.productId)!.sold_g).toBe(500);
    expect(stockRows.find((r) => r.product_id === prawns.productId)!.sold_g).toBe(300);

    const { rows: orderItemRows } = await pool.query(
      `select product_id, quantity, unit_price_paise from public.order_items
       where order_id = $1`,
      [confirmData.order_id],
    );
    // Exactly one receipt line for the combo, at its bundle price — not one
    // line per component.
    expect(orderItemRows).toHaveLength(1);
    expect(orderItemRows[0].product_id).toBe(comboProductId);
    expect(orderItemRows[0].unit_price_paise).toBe(50000);
  });
});
