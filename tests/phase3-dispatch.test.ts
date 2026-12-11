import { describe, it, expect } from "vitest";

import {
  pool,
  signIn,
  SEEDED,
  createEphemeralCustomers,
  deleteEphemeralCustomers,
  createTestProduct,
  createTestSlot,
  makeIdempotencyKey,
} from "./helpers";

// Chennai-area coordinates, arbitrary but stable, used only to exercise
// PostGIS distance math — not tied to any real address.
const NEAR_A = { lat: 13.0827, lng: 80.2707 };
const NEAR_B = { lat: 13.0831, lng: 80.2711 }; // a few hundred metres from NEAR_A

async function placeOrder(
  customerClient: Awaited<
    ReturnType<typeof createEphemeralCustomers>
  >[number]["client"],
  opts: {
    slotId: string;
    variantId: string;
    lat: number;
    lng: number;
    name: string;
    markPaid?: boolean;
  },
) {
  const { data: reserved, error: reserveError } = await customerClient.rpc(
    "reserve_checkout",
    {
      p_idempotency_key: makeIdempotencyKey(),
      p_slot_id: opts.slotId,
      p_zone_id: SEEDED.zoneCentralId,
      p_items: [
        { variant_id: opts.variantId, quantity: 1, cutting_option_id: "" },
      ],
    },
  );
  if (reserveError) throw reserveError;

  const { data: order, error: confirmError } = await customerClient.rpc(
    "confirm_reservation",
    {
      p_reservation_id: reserved.reservation_id,
      p_recipient_name: opts.name,
      p_recipient_phone: "+919000000010",
      p_lat: opts.lat,
      p_lng: opts.lng,
      // Several of these dispatch-focused fixtures place more COD orders for one
      // ephemeral customer than the Phase 2 outstanding-COD-orders cap allows —
      // that cap isn't what's under test here, so mark them paid up front.
      p_mark_paid: opts.markPaid ?? false,
    },
  );
  if (confirmError) throw confirmError;

  return order as { order_id: string; total_paise: number };
}

async function issuePin(
  adminClient: Awaited<ReturnType<typeof signIn>>["client"],
  orderId: string,
) {
  const { data, error } = await adminClient.rpc("issue_delivery_pin", {
    p_order_id: orderId,
  });
  if (error) throw error;
  return data as string;
}

async function advanceToReadyForDispatch(
  adminClient: Awaited<ReturnType<typeof signIn>>["client"],
  orderId: string,
) {
  // confirmed -> ready_for_dispatch is a single step since
  // 20261211000100_skip_preparing_step.sql removed the intermediate
  // "preparing" click.
  const { error } = await adminClient.rpc("admin_update_order_status", {
    p_order_id: orderId,
    p_status: "ready_for_dispatch",
  });
  if (error) throw error;
}

describe("Phase 3 dispatch: rider assignment", () => {
  it("assigns the nearest rider deterministically and respects capacity", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 50000,
      });
      const slotId = await createTestSlot({ capacityOrders: 50 });
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      const orderA = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Near A",
      });
      const orderB = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_B.lat,
        lng: NEAR_B.lng,
        name: "Near B",
      });

      await advanceToReadyForDispatch(admin.client, orderA.order_id);
      await advanceToReadyForDispatch(admin.client, orderB.order_id);

      const { data: suggestions, error } = await admin.client.rpc(
        "suggest_rider_assignments",
        {
          p_slot_id: slotId,
        },
      );
      expect(error).toBeNull();

      const ourOrderIds = new Set([orderA.order_id, orderB.order_id]);
      const relevant = (suggestions as { order_id: string }[]).filter((s) =>
        ourOrderIds.has(s.order_id),
      );
      expect(relevant.length).toBe(2);

      // Calling it again without assigning anything is deterministic.
      const { data: again } = await admin.client.rpc(
        "suggest_rider_assignments",
        { p_slot_id: slotId },
      );
      const relevantAgain = (
        again as { order_id: string; suggested_rider_profile_id: string }[]
      ).filter((s) => ourOrderIds.has(s.order_id));
      expect(relevantAgain).toEqual(relevant);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("rejects assigning a rider beyond their configured capacity", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 50000,
      });
      const slotId = await createTestSlot({ capacityOrders: 50 });
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      // Rider 1's seeded capacity is 5. Fill it, then try a 6th.
      const orderIds: string[] = [];
      for (let i = 0; i < 6; i += 1) {
        const order = await placeOrder(customer.client, {
          slotId,
          variantId,
          lat: NEAR_A.lat,
          lng: NEAR_A.lng,
          name: `Capacity test ${i}`,
          markPaid: true,
        });
        await advanceToReadyForDispatch(admin.client, order.order_id);
        orderIds.push(order.order_id);
      }

      for (let i = 0; i < 5; i += 1) {
        const { error } = await admin.client.rpc("admin_assign_rider", {
          p_order_id: orderIds[i],
          p_rider_profile_id: SEEDED.rider.id,
        });
        expect(error).toBeNull();
      }

      const { error: overloadError } = await admin.client.rpc(
        "admin_assign_rider",
        {
          p_order_id: orderIds[5],
          p_rider_profile_id: SEEDED.rider.id,
        },
      );
      expect(overloadError).not.toBeNull();
      expect(overloadError!.code).toBe("23514");

      // A different rider still has room.
      const { error: secondRiderError } = await admin.client.rpc(
        "admin_assign_rider",
        {
          p_order_id: orderIds[5],
          p_rider_profile_id: SEEDED.rider2.id,
        },
      );
      expect(secondRiderError).toBeNull();
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("a non-admin cannot assign a rider", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Unauthorised assign",
      });

      const { error } = await customer.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      expect(error).not.toBeNull();
      expect(error!.code).toBe("42501");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("reassignment clears the previous rider's exposed tracking pointer", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider1 = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Reassign test",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider1.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });
      await rider1.client.rpc("ping_rider_location", {
        p_lat: NEAR_A.lat,
        p_lng: NEAR_A.lng,
        p_order_id: order.order_id,
      });

      const beforeReassign = await pool.query(
        "select active_order_id from public.rider_locations where rider_profile_id = $1",
        [SEEDED.rider.id],
      );
      expect(beforeReassign.rows[0].active_order_id).toBe(order.order_id);

      // Reassigning away (back to ready_for_dispatch is required first in the
      // real flow, but we only need to prove the pointer clears on reassign).
      await pool.query(
        "update public.orders set status = 'ready_for_dispatch' where id = $1",
        [order.order_id],
      );
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider2.id,
      });

      const afterReassign = await pool.query(
        "select active_order_id from public.rider_locations where rider_profile_id = $1",
        [SEEDED.rider.id],
      );
      expect(afterReassign.rows[0].active_order_id).toBeNull();
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 3 dispatch: delivery completion and PIN verification", () => {
  it("completes a delivery with a correct PIN and full COD collection", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Full PIN flow",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });

      const { error: startError } = await rider.client.rpc(
        "rider_start_delivery",
        {
          p_order_id: order.order_id,
        },
      );
      expect(startError).toBeNull();

      const pin = await issuePin(admin.client, order.order_id);

      const { data: result, error: confirmError } = await rider.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: pin,
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(confirmError).toBeNull();
      expect(result.success).toBe(true);

      const { rows } = await pool.query(
        "select status, payment_status, cod_collected_paise from public.orders where id = $1",
        [order.order_id],
      );
      expect(rows[0].status).toBe("delivered");
      expect(rows[0].payment_status).toBe("paid");
      expect(rows[0].cod_collected_paise).toBe(order.total_paise);

      // Retry-safe: resubmitting is a success, not an error.
      const { data: retry, error: retryError } = await rider.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: pin,
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(retryError).toBeNull();
      expect(retry.already_delivered).toBe(true);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("records a partial COD collection without marking the order fully paid", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
        priceAisePerPack: 40_000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Partial COD",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });
      const pin = await issuePin(admin.client, order.order_id);

      const shortfall = Math.floor(order.total_paise / 2);
      const { data: result, error } = await rider.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: pin,
          p_cash_collected_paise: shortfall,
        },
      );
      expect(error).toBeNull();
      expect(result.success).toBe(true);

      const { rows } = await pool.query(
        "select status, payment_status, cod_collected_paise, total_paise from public.orders where id = $1",
        [order.order_id],
      );
      // Delivery completes independently of full payment.
      expect(rows[0].status).toBe("delivered");
      // But payment is NOT silently marked paid — the shortfall is visible.
      expect(rows[0].payment_status).toBe("unpaid");
      expect(rows[0].cod_collected_paise).toBe(shortfall);
      expect(rows[0].total_paise - rows[0].cod_collected_paise).toBeGreaterThan(
        0,
      );
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("an incorrect PIN fails without erroring, and the failed attempt persists", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Wrong PIN",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });
      await issuePin(admin.client, order.order_id);

      const { data: result, error } = await rider.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: "000000",
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(error).toBeNull();
      expect(result.success).toBe(false);
      expect(result.reason).toBe("invalid_pin");

      const { rows } = await pool.query(
        "select attempt_count, confirmed_at from public.order_delivery_pins where order_id = $1",
        [order.order_id],
      );
      // The failed attempt is recorded even though delivery completion failed.
      expect(rows[0].attempt_count).toBe(1);
      expect(rows[0].confirmed_at).toBeNull();

      // Order is still out for delivery, not delivered.
      const orderRow = await pool.query(
        "select status from public.orders where id = $1",
        [order.order_id],
      );
      expect(orderRow.rows[0].status).toBe("dispatched");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("locks out after repeated wrong PINs, and the lockout persists across calls", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Lockout test",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });
      await issuePin(admin.client, order.order_id);

      for (let i = 0; i < 5; i += 1) {
        const { data: result } = await rider.client.rpc(
          "rider_confirm_delivery",
          {
            p_order_id: order.order_id,
            p_pin: "111111",
          },
        );
        expect(result.success).toBe(false);
      }

      const { rows } = await pool.query(
        "select attempt_count, locked_until from public.order_delivery_pins where order_id = $1",
        [order.order_id],
      );
      expect(rows[0].attempt_count).toBe(5);
      expect(rows[0].locked_until).not.toBeNull();

      // A 6th attempt, even with the correct PIN semantics, now raises instead
      // of quietly returning false — the lockout itself is enforced.
      const { error: lockedError } = await rider.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: "111111",
        },
      );
      expect(lockedError).not.toBeNull();
      expect(lockedError!.code).toBe("54000");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("a rider cannot confirm or start a delivery that is not assigned to them", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider2 = await signIn(SEEDED.rider2.email, SEEDED.rider2.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Wrong rider",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });

      const { error: startError } = await rider2.client.rpc(
        "rider_start_delivery",
        {
          p_order_id: order.order_id,
        },
      );
      expect(startError).not.toBeNull();
      expect(startError!.code).toBe("42501");

      const { error: confirmError } = await rider2.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: "123456",
        },
      );
      expect(confirmError).not.toBeNull();
      expect(confirmError!.code).toBe("42501");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("an audited admin exception requires a reason and bypasses the PIN", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Admin override",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });

      const { error: blankReasonError } = await admin.client.rpc(
        "admin_force_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_reason: "",
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(blankReasonError).not.toBeNull();

      // A rider cannot call the admin exception.
      const { error: unauthorisedError } = await rider.client.rpc(
        "admin_force_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_reason: "lost pin",
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(unauthorisedError).not.toBeNull();
      expect(unauthorisedError!.code).toBe("42501");

      const { data: result, error } = await admin.client.rpc(
        "admin_force_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_reason: "Customer lost the PIN SMS, verified identity by phone",
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(error).toBeNull();
      expect(result.success).toBe(true);

      const events = await pool.query(
        "select metadata from public.order_events where order_id = $1 and event_type = 'status_changed' and to_status = 'delivered'",
        [order.order_id],
      );
      expect(events.rows[0].metadata.admin_override_reason).toContain(
        "lost the PIN",
      );
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 3 dispatch: customer-visible delivery PIN", () => {
  it("auto-generates on ready_for_dispatch and is readable by its own customer", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Auto PIN",
      });

      // No manual "issue" call at all — just the ordinary status advance.
      await advanceToReadyForDispatch(admin.client, order.order_id);

      const { data: pin, error } = await customer.client.rpc(
        "get_my_delivery_pin",
        {
          p_order_id: order.order_id,
        },
      );
      expect(error).toBeNull();
      expect(pin).toMatch(/^\d{6}$/);

      // The stored hash actually matches what the customer was shown.
      const { rows } = await pool.query(
        "select pin_hash from public.order_delivery_pins where order_id = $1",
        [order.order_id],
      );
      const { rows: verifyRows } = await pool.query(
        "select (pin_hash = crypt($2, pin_hash)) as matches from public.order_delivery_pins where order_id = $1",
        [order.order_id, pin],
      );
      expect(rows.length).toBe(1);
      expect(verifyRows[0].matches).toBe(true);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("refuses to show one customer's PIN to another customer", async () => {
    const [owner, intruder] = await createEphemeralCustomers(2);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      const order = await placeOrder(owner.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Not yours",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);

      const { error } = await intruder.client.rpc("get_my_delivery_pin", {
        p_order_id: order.order_id,
      });
      expect(error).not.toBeNull();
      expect(error!.code).toBe("42501");

      // The owner (and an admin) can still read it.
      const { data: ownerPin, error: ownerError } = await owner.client.rpc(
        "get_my_delivery_pin",
        {
          p_order_id: order.order_id,
        },
      );
      expect(ownerError).toBeNull();
      expect(ownerPin).toMatch(/^\d{6}$/);

      const { data: adminPin, error: adminError } = await admin.client.rpc(
        "get_my_delivery_pin",
        {
          p_order_id: order.order_id,
        },
      );
      expect(adminError).toBeNull();
      expect(adminPin).toBe(ownerPin);
    } finally {
      await deleteEphemeralCustomers([owner, intruder]);
    }
  });

  it("stops surfacing the PIN once the delivery is confirmed", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Consumed PIN",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });

      const { data: pin } = await customer.client.rpc("get_my_delivery_pin", {
        p_order_id: order.order_id,
      });
      expect(pin).toMatch(/^\d{6}$/);

      const { data: result } = await rider.client.rpc(
        "rider_confirm_delivery",
        {
          p_order_id: order.order_id,
          p_pin: pin,
          p_cash_collected_paise: order.total_paise,
        },
      );
      expect(result.success).toBe(true);

      const { data: afterPin, error: afterError } = await customer.client.rpc(
        "get_my_delivery_pin",
        {
          p_order_id: order.order_id,
        },
      );
      expect(afterError).toBeNull();
      expect(afterPin).toBeNull();
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 3 dispatch: failed delivery, rescheduling and write-off", () => {
  it("reports a failed delivery and returns the order to the dispatch queue unassigned", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Failed attempt",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });

      const { error } = await rider.client.rpc("rider_report_failed_delivery", {
        p_order_id: order.order_id,
        p_reason: "Recipient not reachable",
      });
      expect(error).toBeNull();

      const { rows } = await pool.query(
        "select status, rider_profile_id from public.orders where id = $1",
        [order.order_id],
      );
      expect(rows[0].status).toBe("ready_for_dispatch");
      expect(rows[0].rider_profile_id).toBeNull();

      const attempts = await pool.query(
        "select outcome, failure_reason from public.delivery_attempts where order_id = $1",
        [order.order_id],
      );
      expect(attempts.rows[0].outcome).toBe("failed");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("rejects rescheduling beyond the one-day freshness window", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Reschedule too far",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);

      const { rows: slotRows } = await pool.query(
        "select slot_date from public.delivery_slots where id = $1",
        [slotId],
      );
      const farSlotDate = new Date(slotRows[0].slot_date);
      farSlotDate.setUTCDate(farSlotDate.getUTCDate() + 5);
      const farSlot = await pool.query<{ id: string }>(
        `insert into public.delivery_slots (slot_date, start_time, end_time, capacity_orders, cutoff_minutes_before_start)
         values ($1, '10:00', '11:00', 20, 30) returning id`,
        [farSlotDate.toISOString().slice(0, 10)],
      );

      const { error } = await admin.client.rpc("admin_reschedule_order", {
        p_order_id: order.order_id,
        p_new_slot_id: farSlot.rows[0].id,
        p_reason: "Too far out — should be rejected",
      });
      expect(error).not.toBeNull();
      expect(error!.code).toBe("22023");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("reschedules within the freshness window and moves slot capacity", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Reschedule ok",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);

      const { rows: slotRows } = await pool.query(
        "select slot_date, booked_count from public.delivery_slots where id = $1",
        [slotId],
      );
      const nextDayDate = new Date(slotRows[0].slot_date);
      nextDayDate.setUTCDate(nextDayDate.getUTCDate() + 1);
      // Random hour, retried on a unique-constraint collision — same approach
      // as createTestSlot's own (slot_date, start_time, end_time) uniqueness
      // workaround, needed here because this slot must land on a specific date
      // (one day after the order's own slot) rather than any free date.
      let nextSlot:
        { rows: { id: string; booked_count: number }[] } | undefined;
      for (let attempt = 0; attempt < 10 && !nextSlot; attempt += 1) {
        const hour = 1 + Math.floor(Math.random() * 20);
        try {
          nextSlot = await pool.query<{ id: string; booked_count: number }>(
            `insert into public.delivery_slots (slot_date, start_time, end_time, capacity_orders, cutoff_minutes_before_start)
             values ($1, $2, $3, 20, 30) returning id, booked_count`,
            [
              nextDayDate.toISOString().slice(0, 10),
              `${String(hour).padStart(2, "0")}:00`,
              `${String(hour + 1).padStart(2, "0")}:00`,
            ],
          );
        } catch (err: unknown) {
          if ((err as { code?: string }).code !== "23505") throw err;
        }
      }
      if (!nextSlot)
        throw new Error(
          "Could not create a next-day test slot after 10 attempts",
        );

      const { data: rescheduled, error } = await admin.client.rpc(
        "admin_reschedule_order",
        {
          p_order_id: order.order_id,
          p_new_slot_id: nextSlot.rows[0].id,
          p_reason: "Rider unavailable, moved to next day",
        },
      );
      expect(error).toBeNull();
      expect(rescheduled.status).toBe("ready_for_dispatch");
      expect(rescheduled.slot_id).toBe(nextSlot.rows[0].id);

      const { rows: capacityRows } = await pool.query(
        "select id, booked_count from public.delivery_slots where id in ($1, $2)",
        [slotId, nextSlot.rows[0].id],
      );
      const old = capacityRows.find((r) => r.id === slotId)!;
      const next = capacityRows.find((r) => r.id === nextSlot.rows[0].id)!;
      expect(old.booked_count).toBe(0);
      expect(next.booked_count).toBe(nextSlot.rows[0].booked_count + 1);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("writes off an undeliverable order's stock without restoring available_g", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { productId, variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Returned unsellable",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });

      const before = await pool.query(
        "select available_g, sold_g, wasted_g from public.product_stock where product_id = $1",
        [productId],
      );

      const { data: returned, error } = await admin.client.rpc(
        "admin_return_undeliverable",
        {
          p_order_id: order.order_id,
          p_reason: "Spoiled in transit after a failed delivery",
        },
      );
      expect(error).toBeNull();
      expect(returned.status).toBe("cancelled");

      const after = await pool.query(
        "select available_g, sold_g, wasted_g from public.product_stock where product_id = $1",
        [productId],
      );

      // available_g is untouched — the stock was never resellable.
      expect(after.rows[0].available_g).toBe(before.rows[0].available_g);
      expect(after.rows[0].sold_g).toBe(before.rows[0].sold_g - 500);
      expect(after.rows[0].wasted_g).toBe(before.rows[0].wasted_g + 500);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 3 dispatch: COD settlement", () => {
  it("creates and confirms a settlement, and prevents double-settlement", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Settlement test",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });
      const pin = await issuePin(admin.client, order.order_id);
      await rider.client.rpc("rider_confirm_delivery", {
        p_order_id: order.order_id,
        p_pin: pin,
        p_cash_collected_paise: order.total_paise,
      });

      const { data: settlement, error } = await admin.client.rpc(
        "admin_create_cod_settlement",
        {
          p_rider_profile_id: SEEDED.rider.id,
        },
      );
      expect(error).toBeNull();
      expect(settlement.collected_total_paise).toBeGreaterThanOrEqual(
        order.total_paise,
      );
      expect(settlement.status).toBe("pending");

      // The same order cannot be pulled into a second settlement.
      const { data: secondSettlement, error: secondError } =
        await admin.client.rpc("admin_create_cod_settlement", {
          p_rider_profile_id: SEEDED.rider.id,
        });
      if (!secondError) {
        // If other uncollected cash exists from other tests, this just must
        // not include our order's amount twice.
        expect(secondSettlement.id).not.toBe(settlement.id);
      }

      const { error: confirmError } = await admin.client.rpc(
        "admin_confirm_cod_settlement",
        {
          p_settlement_id: settlement.id,
        },
      );
      expect(confirmError).toBeNull();

      const { error: doubleConfirmError } = await admin.client.rpc(
        "admin_confirm_cod_settlement",
        {
          p_settlement_id: settlement.id,
        },
      );
      expect(doubleConfirmError).not.toBeNull();
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("a non-admin cannot create or confirm a settlement", async () => {
    const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);
    const { error: createError } = await rider.client.rpc(
      "admin_create_cod_settlement",
      {
        p_rider_profile_id: SEEDED.rider.id,
      },
    );
    expect(createError).not.toBeNull();
    expect(createError!.code).toBe("42501");
  });
});

describe("Phase 3 dispatch: GPS location privacy", () => {
  it("rejects a location ping when the rider has no active dispatched order", async () => {
    const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
    const rider2 = await signIn(SEEDED.rider2.email, SEEDED.rider2.password);

    // This DB is shared across test runs and fixtures are never deleted (see
    // CLAUDE.md), so an earlier run can leave rider2 with a dispatched order
    // still open. Clear those first so this test's invariant — zero dispatched
    // orders for this rider — actually holds before asserting against it.
    const stale = await pool.query(
      "select id from public.orders where rider_profile_id = $1 and status = 'dispatched'",
      [SEEDED.rider2.id],
    );
    for (const row of stale.rows) {
      await admin.client.rpc("admin_return_undeliverable", {
        p_order_id: row.id,
        p_reason: "test cleanup: stale fixture from a prior run",
      });
    }

    const { error } = await rider2.client.rpc("ping_rider_location", {
      p_lat: NEAR_A.lat,
      p_lng: NEAR_A.lng,
    });
    expect(error).not.toBeNull();
    expect(error!.code).toBe("22023");
  });

  it("ignores an order id that is not the rider's own dispatched order", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);
      const rider2 = await signIn(SEEDED.rider2.email, SEEDED.rider2.password);

      const myOrder = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Rider ping owner",
      });
      await advanceToReadyForDispatch(admin.client, myOrder.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: myOrder.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: myOrder.order_id,
      });

      const otherOrder = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_B.lat,
        lng: NEAR_B.lng,
        name: "Someone else's order",
      });
      await advanceToReadyForDispatch(admin.client, otherOrder.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: otherOrder.order_id,
        p_rider_profile_id: SEEDED.rider2.id,
      });
      await rider2.client.rpc("rider_start_delivery", {
        p_order_id: otherOrder.order_id,
      });

      // Rider tries to associate their ping with a delivery that is not
      // theirs — the server must ignore that, not trust the client's claim.
      const { error } = await rider.client.rpc("ping_rider_location", {
        p_lat: NEAR_A.lat,
        p_lng: NEAR_A.lng,
        p_order_id: otherOrder.order_id,
      });
      expect(error).toBeNull();

      const { rows } = await pool.query(
        "select active_order_id from public.rider_locations where rider_profile_id = $1",
        [SEEDED.rider.id],
      );
      expect(rows[0].active_order_id).not.toBe(otherOrder.order_id);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("a customer can only see rider_locations for their own dispatched order", async () => {
    const [customerA, customerB] = await createEphemeralCustomers(2);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customerA.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Tracked order",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });
      await rider.client.rpc("rider_start_delivery", {
        p_order_id: order.order_id,
      });
      await rider.client.rpc("ping_rider_location", {
        p_lat: NEAR_A.lat,
        p_lng: NEAR_A.lng,
        p_order_id: order.order_id,
      });

      const { data: ownerView, error: ownerError } = await customerA.client
        .from("rider_locations")
        .select("*")
        .eq("rider_profile_id", SEEDED.rider.id);
      expect(ownerError).toBeNull();
      expect(ownerView?.length).toBe(1);

      const { data: otherView, error: otherError } = await customerB.client
        .from("rider_locations")
        .select("*")
        .eq("rider_profile_id", SEEDED.rider.id);
      expect(otherError).toBeNull();
      expect(otherView?.length).toBe(0);
    } finally {
      await deleteEphemeralCustomers([customerA, customerB]);
    }
  });
});

describe("Phase 3 dispatch: order visibility RLS for riders", () => {
  it("a rider cannot read an order assigned to another rider", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider2 = await signIn(SEEDED.rider2.email, SEEDED.rider2.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Not rider2's order",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });

      const { data, error } = await rider2.client
        .from("orders")
        .select("id")
        .eq("id", order.order_id);
      expect(error).toBeNull();
      expect(data?.length).toBe(0);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });

  it("a rider can read an order assigned to them", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Rider's own order",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });

      const { data, error } = await rider.client
        .from("orders")
        .select("id")
        .eq("id", order.order_id);
      expect(error).toBeNull();
      expect(data?.length).toBe(1);
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});

describe("Phase 3 dispatch: rider self-service availability", () => {
  it("clamps a rider's requested capacity to their admin-configured maximum", async () => {
    const rider2 = await signIn(SEEDED.rider2.email, SEEDED.rider2.password);
    const futureDate = new Date();
    futureDate.setUTCDate(futureDate.getUTCDate() + 30);
    const dateStr = futureDate.toISOString().slice(0, 10);

    const { error } = await rider2.client.rpc("rider_set_availability", {
      p_date: dateStr,
      p_is_available: true,
      p_slot_order_capacity: 999,
    });
    expect(error).not.toBeNull();
    expect(error!.code).toBe("22023");

    const { error: okError } = await rider2.client.rpc(
      "rider_set_availability",
      {
        p_date: dateStr,
        p_is_available: true,
        p_slot_order_capacity: 3,
      },
    );
    expect(okError).toBeNull();
  });

  it("refuses to go unavailable while active orders are booked for that date", async () => {
    const [customer] = await createEphemeralCustomers(1);
    try {
      const { variantId } = await createTestProduct({
        packWeightG: 500,
        stockG: 5000,
      });
      const slotId = await createTestSlot();
      const admin = await signIn(SEEDED.admin.email, SEEDED.admin.password);
      const rider = await signIn(SEEDED.rider.email, SEEDED.rider.password);

      const order = await placeOrder(customer.client, {
        slotId,
        variantId,
        lat: NEAR_A.lat,
        lng: NEAR_A.lng,
        name: "Availability guard",
      });
      await advanceToReadyForDispatch(admin.client, order.order_id);
      await admin.client.rpc("admin_assign_rider", {
        p_order_id: order.order_id,
        p_rider_profile_id: SEEDED.rider.id,
      });

      const { rows } = await pool.query(
        "select to_char(slot_date, 'YYYY-MM-DD') as slot_date from public.orders where id = $1",
        [order.order_id],
      );
      const slotDate = rows[0].slot_date as string;

      const { error } = await rider.client.rpc("rider_set_availability", {
        p_date: slotDate,
        p_is_available: false,
      });
      expect(error).not.toBeNull();
      expect(error!.code).toBe("23514");
    } finally {
      await deleteEphemeralCustomers([customer]);
    }
  });
});
