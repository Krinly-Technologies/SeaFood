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

describe("expired reservations", () => {
  it("release held stock and slot capacity without a cron job", async () => {
    const { productId } = await createTestProduct({ packWeightG: 500, stockG: 1000 });
    const { rows: variantRows } = await pool.query<{ id: string }>(
      `select id from public.product_variants where product_id = $1`,
      [productId],
    );
    const variantId = variantRows[0].id;

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { error, data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    });
    expect(error).toBeNull();
    const reservationId = data.reservation_id as string;

    // Confirm the hold actually took effect before simulating time passing.
    const before = await pool.query(
      `select available_g, reserved_g from public.product_stock where product_id = $1`,
      [productId],
    );
    expect(before.rows[0].available_g).toBe(500);
    expect(before.rows[0].reserved_g).toBe(500);

    // Simulate the reservation's TTL having elapsed. reserve_checkout clamps
    // the minimum TTL to 60 seconds, so rather than sleeping in the test suite,
    // we move the clock the one place it's actually read from.
    await pool.query(
      `update public.checkout_reservations set expires_at = now() - interval '1 minute'
       where id = $1`,
      [reservationId],
    );

    // No cron job triggers this in production either — it is swept lazily, here
    // via the same anon/authenticated-callable RPC a real checkout page would
    // invoke when loading slot availability.
    const { error: sweepError, data: releasedCount } = await user.client.rpc(
      "expire_stale_reservations",
    );
    expect(sweepError).toBeNull();
    expect(releasedCount).toBeGreaterThanOrEqual(1);

    const after = await pool.query(
      `select available_g, reserved_g from public.product_stock where product_id = $1`,
      [productId],
    );
    expect(after.rows[0].available_g).toBe(1000);
    expect(after.rows[0].reserved_g).toBe(0);

    const slot = await pool.query(
      `select reserved_count, booked_count from public.delivery_slots where id = $1`,
      [slotId],
    );
    expect(slot.rows[0].reserved_count).toBe(0);
    expect(slot.rows[0].booked_count).toBe(0);

    const reservation = await pool.query(
      `select status, released_at from public.checkout_reservations where id = $1`,
      [reservationId],
    );
    expect(reservation.rows[0].status).toBe("expired");
    expect(reservation.rows[0].released_at).not.toBeNull();
  });

  it("is safe to run concurrently without double-releasing the same hold", async () => {
    const { productId } = await createTestProduct({ packWeightG: 500, stockG: 500 });
    const { rows: variantRows } = await pool.query<{ id: string }>(
      `select id from public.product_variants where product_id = $1`,
      [productId],
    );
    const variantId = variantRows[0].id;

    const slotId = await createTestSlot();
    const [user] = await createEphemeralCustomers(1);
    cleanupUsers = [user];

    const { data } = await user.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1 }],
    });

    await pool.query(
      `update public.checkout_reservations set expires_at = now() - interval '1 minute'
       where id = $1`,
      [data.reservation_id],
    );

    // Two sweeps racing: the advisory-lock single-flight guard inside
    // expire_stale_reservations should make the second one a no-op rather than
    // a second release of grams that are already back in available_g.
    await Promise.all([
      user.client.rpc("expire_stale_reservations"),
      user.client.rpc("expire_stale_reservations"),
    ]);

    const { rows } = await pool.query(
      `select available_g, reserved_g from public.product_stock where product_id = $1`,
      [productId],
    );
    expect(rows[0].available_g).toBe(500);
    expect(rows[0].reserved_g).toBe(0);
  });
});
