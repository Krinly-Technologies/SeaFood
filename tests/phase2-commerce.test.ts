import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createEphemeralCustomers,
  createTestProduct,
  createTestSlot,
  deleteEphemeralCustomers,
  makeIdempotencyKey,
  pool,
  SEEDED,
  signIn,
} from "./helpers";

describe("Phase 2 commerce: coupons", () => {
  let customer: Awaited<ReturnType<typeof createEphemeralCustomers>>[number];
  let couponCode: string;
  let couponId: string;
  let variantId: string;
  let slotId: string;

  beforeAll(async () => {
    [customer] = await createEphemeralCustomers(1);
    couponCode = `ZZTEST${randomUUID().slice(0, 6).toUpperCase()}`;

    const { rows } = await pool.query<{ id: string }>(
      `insert into public.coupons (code, discount_type, value, min_order_paise, usage_limit_per_customer)
       values ($1, 'percent', 10, 0, 1)
       returning id`,
      [couponCode],
    );
    couponId = rows[0].id;

    ({ variantId } = await createTestProduct({ packWeightG: 500, stockG: 10_000 }));
    slotId = await createTestSlot();
  });

  afterAll(async () => {
    await deleteEphemeralCustomers([customer]);
    // Not deleted: a redeemed coupon has coupon_redemptions rows referencing it
    // ON DELETE RESTRICT, same rule that protects real redemption history.
    // `npm run db:reset` clears it between runs — the same convention as the
    // "[TEST] " product fixtures.
  });

  it("validate_coupon reports a valid discount before checkout", async () => {
    const { data, error } = await customer.client.rpc("validate_coupon", {
      p_code: couponCode,
      p_subtotal_paise: 40_000,
    });

    expect(error).toBeNull();
    expect(data.valid).toBe(true);
    expect(data.discount_paise).toBe(4000); // 10% of 40000
  });

  it("applies the coupon discount through reserve_checkout and confirm_reservation", async () => {
    const { data: reserved, error: reserveError } = await customer.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      p_coupon_code: couponCode,
    });

    expect(reserveError).toBeNull();
    expect(reserved.discount_paise).toBe(4000);
    expect(reserved.total_paise).toBe(reserved.subtotal_paise + reserved.delivery_fee_paise - 4000);

    const { data: order, error: confirmError } = await customer.client.rpc("confirm_reservation", {
      p_reservation_id: reserved.reservation_id,
      p_recipient_name: "Coupon Tester",
      p_recipient_phone: "+919000000001",
    });

    expect(confirmError).toBeNull();

    const { rows: redemptions } = await pool.query(
      "select discount_paise from public.coupon_redemptions where order_id = $1",
      [order.order_id],
    );
    expect(redemptions).toHaveLength(1);
    expect(redemptions[0].discount_paise).toBe(4000);

    const { rows: couponRows } = await pool.query(
      "select used_count from public.coupons where id = $1",
      [couponId],
    );
    expect(couponRows[0].used_count).toBe(1);
  });

  it("rejects a second use past the per-customer usage limit", async () => {
    const secondSlot = await createTestSlot();

    const { data: reserved } = await customer.client.rpc("reserve_checkout", {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: secondSlot,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      p_coupon_code: couponCode,
    });

    // reserve_checkout surfaces the coupon error as a hard failure so a stale
    // code can never silently apply — the reservation itself must not be made.
    expect(reserved).toBeNull();
  });
});

describe("Phase 2 commerce: cancellation restores stock and slot capacity", () => {
  it("a customer can cancel a just-confirmed order and get their stock/slot back", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { productId, variantId } = await createTestProduct({ packWeightG: 500, stockG: 5000 });
      const slotId = await createTestSlot({ capacityOrders: 3 });

      const { data: reserved } = await customer.client.rpc("reserve_checkout", {
        p_idempotency_key: makeIdempotencyKey(),
        p_slot_id: slotId,
        p_zone_id: SEEDED.zoneCentralId,
        p_items: [{ variant_id: variantId, quantity: 2, cutting_option_id: "" }],
      });

      const { data: order } = await customer.client.rpc("confirm_reservation", {
        p_reservation_id: reserved.reservation_id,
        p_recipient_name: "Cancel Tester",
        p_recipient_phone: "+919000000002",
      });

      const { rows: beforeStock } = await pool.query(
        "select available_g, sold_g from public.product_stock where product_id = $1",
        [productId],
      );
      expect(beforeStock[0].available_g).toBe(4000); // 5000 - 2*500
      expect(beforeStock[0].sold_g).toBe(1000);

      const { data: cancelled, error: cancelError } = await customer.client.rpc("cancel_order", {
        p_order_id: order.order_id,
        p_reason: "Test cancellation",
      });

      expect(cancelError).toBeNull();
      expect(cancelled.status).toBe("cancelled");

      const { rows: afterStock } = await pool.query(
        "select available_g, sold_g from public.product_stock where product_id = $1",
        [productId],
      );
      expect(afterStock[0].available_g).toBe(5000);
      expect(afterStock[0].sold_g).toBe(0);

      const { rows: slotRows } = await pool.query(
        "select booked_count from public.delivery_slots where id = $1",
        [slotId],
      );
      expect(slotRows[0].booked_count).toBe(0);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("blocks a customer from self-cancelling once the order is already being prepared", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({ packWeightG: 500, stockG: 5000 });
      const slotId = await createTestSlot();

      const { data: reserved } = await customer.client.rpc("reserve_checkout", {
        p_idempotency_key: makeIdempotencyKey(),
        p_slot_id: slotId,
        p_zone_id: SEEDED.zoneCentralId,
        p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      });

      const { data: order } = await customer.client.rpc("confirm_reservation", {
        p_reservation_id: reserved.reservation_id,
        p_recipient_name: "Prep Tester",
        p_recipient_phone: "+919000000003",
      });

      // Move the order along as admin before the customer tries to cancel it.
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      await admin.client.rpc("admin_update_order_status", {
        p_order_id: order.order_id,
        p_status: "ready_for_dispatch",
      });

      const { error } = await customer.client.rpc("cancel_order", { p_order_id: order.order_id });
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/already being prepared/i);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 2 commerce: Cash-on-Delivery outstanding order cap", () => {
  it("rejects confirming past the configured cap of unpaid orders", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      await pool.query(
        `update public.business_settings set value = '1'::jsonb where key = 'max_outstanding_cod_orders'`,
      );

      const { variantId } = await createTestProduct({ packWeightG: 500, stockG: 10_000 });

      // First order succeeds and counts against the cap.
      const slot1 = await createTestSlot();
      const { data: res1 } = await customer.client.rpc("reserve_checkout", {
        p_idempotency_key: makeIdempotencyKey(),
        p_slot_id: slot1,
        p_zone_id: SEEDED.zoneCentralId,
        p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      });
      const { error: firstError } = await customer.client.rpc("confirm_reservation", {
        p_reservation_id: res1.reservation_id,
        p_recipient_name: "Cap Tester",
        p_recipient_phone: "+919000000004",
      });
      expect(firstError).toBeNull();

      // Second order's reservation succeeds (stock/slot holds are independent of
      // the COD cap), but confirming it must fail.
      const slot2 = await createTestSlot();
      const { data: res2 } = await customer.client.rpc("reserve_checkout", {
        p_idempotency_key: makeIdempotencyKey(),
        p_slot_id: slot2,
        p_zone_id: SEEDED.zoneCentralId,
        p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      });
      const { error: secondError } = await customer.client.rpc("confirm_reservation", {
        p_reservation_id: res2.reservation_id,
        p_recipient_name: "Cap Tester",
        p_recipient_phone: "+919000000004",
      });

      expect(secondError).not.toBeNull();
      expect(secondError!.message).toMatch(/Cash on Delivery/i);
    } finally {
      await pool.query(
        `update public.business_settings set value = '3'::jsonb where key = 'max_outstanding_cod_orders'`,
      );
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 2 commerce: admin order status progression", () => {
  it("moves an order through the pipeline and records cash collection on delivery", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({ packWeightG: 500, stockG: 5000 });
      const slotId = await createTestSlot();

      const { data: reserved } = await customer.client.rpc("reserve_checkout", {
        p_idempotency_key: makeIdempotencyKey(),
        p_slot_id: slotId,
        p_zone_id: SEEDED.zoneCentralId,
        p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      });
      const { data: order } = await customer.client.rpc("confirm_reservation", {
        p_reservation_id: reserved.reservation_id,
        p_recipient_name: "Pipeline Tester",
        p_recipient_phone: "+919000000005",
      });

      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      for (const status of ["ready_for_dispatch", "dispatched"]) {
        const { error } = await admin.client.rpc("admin_update_order_status", {
          p_order_id: order.order_id,
          p_status: status,
        });
        expect(error).toBeNull();
      }

      // Phase 3 closes the direct dispatched -> delivered bypass on this
      // function: completing a delivery now requires PIN verification
      // (rider_confirm_delivery) or an audited admin exception
      // (admin_force_confirm_delivery) — see tests/phase3-dispatch.test.ts.
      const { error: directError } = await admin.client.rpc("admin_update_order_status", {
        p_order_id: order.order_id,
        p_status: "delivered",
      });
      expect(directError).not.toBeNull();
      expect(directError!.code).toBe("22023");

      const { data: completion, error: completionError } = await admin.client.rpc(
        "admin_force_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_reason: "No rider assignment in this fixture — admin completes directly",
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(completionError).toBeNull();
      expect(completion.success).toBe(true);

      const { rows } = await pool.query(
        "select status, payment_status from public.orders where id = $1",
        [order.order_id],
      );
      expect(rows[0].status).toBe("delivered");
      expect(rows[0].payment_status).toBe("paid");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("a non-admin cannot advance order status", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({ packWeightG: 500, stockG: 5000 });
      const slotId = await createTestSlot();
      const { data: reserved } = await customer.client.rpc("reserve_checkout", {
        p_idempotency_key: makeIdempotencyKey(),
        p_slot_id: slotId,
        p_zone_id: SEEDED.zoneCentralId,
        p_items: [{ variant_id: variantId, quantity: 1, cutting_option_id: "" }],
      });
      const { data: order } = await customer.client.rpc("confirm_reservation", {
        p_reservation_id: reserved.reservation_id,
        p_recipient_name: "Unauthorised Tester",
        p_recipient_phone: "+919000000006",
      });

      const { error } = await customer.client.rpc("admin_update_order_status", {
        p_order_id: order.order_id,
        p_status: "ready_for_dispatch",
      });

      expect(error).not.toBeNull();
      expect(error!.code).toBe("42501");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});
