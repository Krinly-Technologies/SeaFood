"use server";

import { randomUUID } from "node:crypto";

import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

// Every mutation below calls straight through to a SECURITY DEFINER RPC
// (reserve_checkout / confirm_reservation / save_customer_address / cancel_order).
// requireUser() here is a UX convenience (a clear redirect instead of a confused
// error) — the RPCs re-check auth.uid() themselves and are the real boundary,
// per CLAUDE.md.

export type CartLine = {
  variantId: string;
  quantity: number;
  cuttingOptionId: string | null;
};

type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string };

export async function checkCoupon(
  code: string,
  subtotalPaise: number,
): Promise<ActionResult<{ discountPaise: number; code: string; description: string | null }>> {
  await requireUser("/login");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("validate_coupon", {
    p_code: code,
    p_subtotal_paise: subtotalPaise,
  });

  if (error) return { ok: false, message: error.message };

  const result = data as {
    valid: boolean;
    message?: string;
    discount_paise?: number;
    code?: string;
    description?: string | null;
  };

  if (!result.valid) return { ok: false, message: result.message ?? "Invalid coupon" };

  return {
    ok: true,
    data: {
      discountPaise: result.discount_paise ?? 0,
      code: result.code ?? code.toUpperCase(),
      description: result.description ?? null,
    },
  };
}

export async function reserveCheckout(input: {
  items: CartLine[];
  slotId: string;
  zoneId: string;
  couponCode?: string | null;
}): Promise<
  ActionResult<{
    reservationId: string;
    expiresAt: string;
    subtotalPaise: number;
    deliveryFeePaise: number;
    discountPaise: number;
    totalPaise: number;
  }>
> {
  await requireUser("/login");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("reserve_checkout", {
    p_idempotency_key: randomUUID(),
    p_slot_id: input.slotId,
    p_zone_id: input.zoneId,
    p_items: input.items.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
      cutting_option_id: item.cuttingOptionId ?? "",
    })),
    p_coupon_code: input.couponCode ?? undefined,
  });

  if (error) return { ok: false, message: error.message };

  const result = data as {
    reservation_id: string;
    expires_at: string;
    subtotal_paise: number;
    delivery_fee_paise: number;
    discount_paise: number;
    total_paise: number;
  };

  return {
    ok: true,
    data: {
      reservationId: result.reservation_id,
      expiresAt: result.expires_at,
      subtotalPaise: result.subtotal_paise,
      deliveryFeePaise: result.delivery_fee_paise,
      discountPaise: result.discount_paise,
      totalPaise: result.total_paise,
    },
  };
}

export async function confirmOrder(input: {
  reservationId: string;
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  pincode: string;
  lat?: number | null;
  lng?: number | null;
  customerNote?: string | null;
}): Promise<ActionResult<{ orderId: string; orderNumber: string; totalPaise: number }>> {
  await requireUser("/login");
  const supabase = await createClient();

  // Cash on Delivery only in Phase 2: provider stays 'manual', mark_paid stays
  // false. Payment becomes 'paid' only when admin_update_order_status records
  // the cash actually being collected at delivery.
  const { data, error } = await supabase.rpc("confirm_reservation", {
    p_reservation_id: input.reservationId,
    p_recipient_name: input.recipientName,
    p_recipient_phone: input.recipientPhone,
    p_address_line1: input.addressLine1,
    p_address_line2: input.addressLine2 ?? undefined,
    p_landmark: input.landmark ?? undefined,
    p_city: input.city,
    p_pincode: input.pincode,
    p_lat: input.lat ?? undefined,
    p_lng: input.lng ?? undefined,
    p_customer_note: input.customerNote ?? undefined,
    p_source: "online",
    p_payment_provider: "manual",
    p_mark_paid: false,
  });

  if (error) return { ok: false, message: error.message };

  const result = data as { order_id: string; order_number: string; total_paise: number };

  return {
    ok: true,
    data: { orderId: result.order_id, orderNumber: result.order_number, totalPaise: result.total_paise },
  };
}

export async function releaseCheckout(reservationId: string): Promise<void> {
  await requireUser("/login");
  const supabase = await createClient();
  await supabase.rpc("release_reservation", { p_reservation_id: reservationId });
}

export async function resolveZoneForLocation(
  lat: number,
  lng: number,
): Promise<{ zoneId: string | null; zoneName: string | null; deliveryFeePaise: number | null }> {
  await requireUser("/login");
  const supabase = await createClient();

  const { data: zone } = await supabase.rpc("resolve_delivery_zone", { p_lat: lat, p_lng: lng });

  return {
    zoneId: zone?.id ?? null,
    zoneName: zone?.name ?? null,
    deliveryFeePaise: zone?.delivery_fee_paise ?? null,
  };
}

export async function getSlotsForZone(zoneId: string) {
  await requireUser("/login");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("available_delivery_slots", {
    p_zone_id: zoneId,
    p_days: 7,
  });

  if (error) throw new Error(error.message);
  return data;
}

// A single round trip for the Cash-on-Delivery flow: reserve the hold, then
// immediately confirm it (there is no payment step to wait on). If confirm
// fails — a race on stock/slot, or the COD-outstanding cap — the hold is
// released rather than left to expire on its own.
export async function placeCodOrder(input: {
  items: CartLine[];
  slotId: string;
  zoneId: string;
  couponCode?: string | null;
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  pincode: string;
  lat?: number | null;
  lng?: number | null;
  customerNote?: string | null;
}): Promise<ActionResult<{ orderId: string; orderNumber: string; totalPaise: number }>> {
  const reservation = await reserveCheckout(input);
  if (!reservation.ok) return reservation;

  const order = await confirmOrder({ ...input, reservationId: reservation.data.reservationId });

  if (!order.ok) {
    await releaseCheckout(reservation.data.reservationId);
    return order;
  }

  return order;
}

// Reorder quotes against *current* prices and availability, never the
// snapshot on the old order — per spec, a reorder is not a replay.
export async function getReorderLines(orderId: string): Promise<
  ActionResult<
    {
      variantId: string;
      productId: string;
      productSlug: string;
      nameEn: string;
      nameTa: string | null;
      variantLabel: string;
      packWeightG: number;
      unitPricePaise: number;
      cleaningChargePaise: number;
      cuttingOptionId: string | null;
      cuttingName: string | null;
      cuttingChargePaise: number;
      quantity: number;
      imagePath: string | null;
      maxQuantity: number;
      stillAvailable: boolean;
    }[]
  >
> {
  await requireUser("/login");
  const supabase = await createClient();

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, customer_profile_id")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError || !order) return { ok: false, message: "Order not found." };

  const { data: items, error } = await supabase
    .from("order_items")
    .select(
      `quantity, cutting_option_id, product_id,
       product_variants ( id, label, pack_weight_g, price_paise, cleaning_charge_paise, is_active, product_id,
         products ( slug, name_en, name_ta, is_active, is_available,
           product_images ( storage_path, is_primary ) ) )`,
    )
    .eq("order_id", orderId);

  if (error || !items) return { ok: false, message: "Could not load that order's items." };

  // v_variant_availability is a view, not embeddable via a PostgREST FK join —
  // the same reason lib/services/storefront.ts merges it in a second query.
  const variantIds = items.flatMap((item) => (item.product_variants ? [item.product_variants.id] : []));
  const { data: availabilityRows } = await supabase
    .from("v_variant_availability")
    .select("variant_id, available_g, packs_available, is_sellable")
    .in("variant_id", variantIds.length > 0 ? variantIds : [""]);
  const availabilityByVariant = new Map(
    (availabilityRows ?? []).map((row) => [row.variant_id, row]),
  );

  // Likewise, re-quote the cutting charge/name from the live table rather than
  // trust order_items' historical snapshot — composite FKs aren't embeddable
  // through order_items either, so this is its own small lookup.
  const cuttingLookups = items.flatMap((item) =>
    item.cutting_option_id ? [{ productId: item.product_id, cuttingOptionId: item.cutting_option_id }] : [],
  );
  const { data: cuttingRows } =
    cuttingLookups.length > 0
      ? await supabase
          .from("product_cutting_options")
          .select("product_id, cutting_option_id, extra_charge_paise, cutting_options ( name_en )")
          .in("product_id", [...new Set(cuttingLookups.map((c) => c.productId))])
      : { data: [] as never[] };
  const cuttingByKey = new Map(
    (cuttingRows ?? []).map((row) => [`${row.product_id}:${row.cutting_option_id}`, row]),
  );

  const lines = items
    .filter((item) => item.product_variants)
    .map((item) => {
      const variant = item.product_variants!;
      const product = variant.products!;
      const availability = availabilityByVariant.get(variant.id);
      const primaryImage =
        product.product_images.find((img) => img.is_primary) ?? product.product_images[0];
      const cutting = item.cutting_option_id
        ? cuttingByKey.get(`${item.product_id}:${item.cutting_option_id}`)
        : undefined;
      const cuttingCharge = cutting?.extra_charge_paise ?? 0;
      const cuttingName = cutting?.cutting_options?.name_en ?? null;

      return {
        variantId: variant.id,
        productId: variant.product_id,
        productSlug: product.slug,
        nameEn: product.name_en,
        nameTa: product.name_ta,
        variantLabel: variant.label,
        packWeightG: variant.pack_weight_g,
        unitPricePaise: variant.price_paise,
        cleaningChargePaise: variant.cleaning_charge_paise,
        cuttingOptionId: item.cutting_option_id,
        cuttingName,
        cuttingChargePaise: cuttingCharge,
        quantity: item.quantity,
        imagePath: primaryImage?.storage_path ?? null,
        maxQuantity: availability?.packs_available ?? 0,
        stillAvailable: Boolean(
          product.is_active && product.is_available && variant.is_active && availability?.is_sellable,
        ),
      };
    });

  return { ok: true, data: lines };
}

export async function saveAddress(input: {
  id?: string;
  label: string;
  recipientName: string;
  recipientPhone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}): Promise<ActionResult<{ id: string; zoneId: string | null }>> {
  await requireUser("/login");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("save_customer_address", {
    p_recipient_name: input.recipientName,
    p_recipient_phone: input.recipientPhone,
    p_line1: input.line1,
    p_city: input.city,
    p_pincode: input.pincode,
    p_lat: input.lat,
    p_lng: input.lng,
    p_id: input.id ?? undefined,
    p_label: input.label,
    p_line2: input.line2 ?? undefined,
    p_landmark: input.landmark ?? undefined,
    p_is_default: input.isDefault,
  });

  if (error) return { ok: false, message: error.message };

  return { ok: true, data: { id: data.id, zoneId: data.zone_id } };
}
