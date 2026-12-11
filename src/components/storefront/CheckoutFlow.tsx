"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import AddressForm, { type SavedAddress } from "@/components/storefront/AddressForm";
import SlotPicker, { type SlotOption } from "@/components/storefront/SlotPicker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";
import { beginCheckoutEvent, purchaseEvent } from "@/lib/analytics/ecommerce";
import { hasTrackedPurchase, markPurchaseTracked, pushEvent } from "@/lib/analytics/track";
import { checkCoupon, getSlotsForZone, placeCodOrder } from "@/lib/actions/checkout";
import { cartSubtotalPaise, lineTotalPaise, useCartStore } from "@/lib/cart/store";
import { formatGrams, formatPaiseShort } from "@/lib/format";
import type { MyAddress } from "@/lib/services/storefront";

type Step = "address" | "slot" | "review";

function toSavedAddress(row: MyAddress): SavedAddress {
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneName: row.delivery_zones?.name ?? null,
    deliveryFeePaise: row.delivery_zones?.delivery_fee_paise ?? null,
    recipientName: row.recipient_name,
    recipientPhone: row.recipient_phone,
    line1: row.line1,
    line2: row.line2,
    landmark: row.landmark,
    pincode: row.pincode,
    // Saved rows don't expose their raw point back to the client — the zone is
    // already resolved and cached, which is all placing an order needs.
    lat: 0,
    lng: 0,
  };
}

export default function CheckoutFlow({ existingAddresses }: { existingAddresses: MyAddress[] }) {
  const router = useRouter();
  const items = useCartStore((state) => state.items);
  const clearCart = useCartStore((state) => state.clear);

  const [addresses, setAddresses] = useState<SavedAddress[]>(existingAddresses.map(toSavedAddress));
  const [addingNew, setAddingNew] = useState(existingAddresses.length === 0);
  const [selected, setSelected] = useState<SavedAddress | null>(addresses[0] ?? null);
  // A returning customer with one deliverable saved address shouldn't have
  // to tap "Next" just to confirm a choice already made for them — land
  // straight on the slot step. A new customer, or one whose saved address
  // can't be delivered to, still starts at the address step.
  const [step, setStep] = useState<Step>(addresses[0]?.zoneId ? "slot" : "address");

  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discountPaise: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [note, setNote] = useState("");
  const [placing, setPlacing] = useState(false);
  // The cart lives in localStorage, which the server can't see: the server
  // always renders an empty cart, while the browser's first render already has
  // the persisted items. Rendering the real cart before mount made React throw
  // a hydration mismatch on every checkout visit, so the cart-dependent UI
  // waits for mount, the same guard CartButton/MobileBottomNav use.
  const [mounted, setMounted] = useState(false);

  const subtotal = useMemo(() => cartSubtotalPaise(items), [items]);
  const deliveryFee = selected?.deliveryFeePaise ?? 0;
  const discount = coupon?.discountPaise ?? 0;
  const total = Math.max(0, subtotal + deliveryFee - discount);

  useEffect(() => {
    if (step !== "slot" || !selected?.zoneId) return;

    let cancelled = false;
    const startLoading = () => setLoadingSlots(true);
    startLoading();

    getSlotsForZone(selected.zoneId)
      .then((data) => {
        if (!cancelled) setSlots(data as SlotOption[]);
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load delivery slots.");
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [step, selected?.zoneId]);

  useEffect(() => {
    const markMounted = () => setMounted(true);
    markMounted();
    if (items.length === 0) return;
    pushEvent(beginCheckoutEvent(items, cartSubtotalPaise(items) / 100));
    // Fires once when the checkout page first has items to check out, not on
    // every cart edit made while this page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!mounted) {
    return (
      <div className="rounded-xl border border-ink/10 bg-surface p-8 text-center">
        <p className="text-sm text-ink/60">Loading your cart…</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-ink/10 bg-surface p-8 text-center">
        <p className="text-sm text-ink/60">Your cart is empty.</p>
        <Button asChild size="sm">
          <Link href="/shop">Browse today&apos;s catch</Link>
        </Button>
      </div>
    );
  }

  async function handleApplyCoupon() {
    if (!couponInput.trim()) return;
    setApplyingCoupon(true);
    setCouponError(null);
    // A dropped connection makes the Server Action reject instead of
    // returning { ok: false }; without the catch that surfaced as an uncaught
    // promise rejection and left the button disabled for good.
    let result: Awaited<ReturnType<typeof checkCoupon>>;
    try {
      result = await checkCoupon(couponInput.trim(), subtotal);
    } catch {
      setCouponError("Could not check that coupon. Please check your connection and try again.");
      return;
    } finally {
      setApplyingCoupon(false);
    }

    if (!result.ok) {
      setCouponError(result.message);
      setCoupon(null);
      return;
    }

    setCoupon({ code: result.data.code, discountPaise: result.data.discountPaise });
    toast.success(`${result.data.code} applied`);
  }

  async function handlePlaceOrder() {
    if (!selected || !selectedSlotId || placing) return;
    setPlacing(true);

    // Same reason as handleApplyCoupon: a network failure rejects the action.
    // Without this the button stayed on "Placing order…" forever and the
    // customer had no way to retry short of reloading the page.
    let result: Awaited<ReturnType<typeof placeCodOrder>>;
    try {
      result = await placeCodOrder({
        items: items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          cuttingOptionId: item.cuttingOptionId,
        })),
        slotId: selectedSlotId,
        zoneId: selected.zoneId!,
        couponCode: coupon?.code ?? null,
        recipientName: selected.recipientName,
        recipientPhone: selected.recipientPhone,
        addressLine1: selected.line1,
        addressLine2: selected.line2,
        landmark: selected.landmark,
        city: "Chennai",
        pincode: selected.pincode,
        lat: selected.lat || null,
        lng: selected.lng || null,
        customerNote: note || null,
      });
    } catch {
      setPlacing(false);
      toast.error(
        "We couldn't reach the store to place your order. Check your connection, then open My Orders before retrying so you don't order twice.",
      );
      return;
    }

    setPlacing(false);

    if (!result.ok) {
      toast.error(result.message);
      return;
    }

    if (!hasTrackedPurchase(result.data.orderId)) {
      pushEvent(
        purchaseEvent({
          orderId: result.data.orderId,
          orderNumber: result.data.orderNumber,
          valueRupees: result.data.totalPaise / 100,
          shippingRupees: deliveryFee / 100,
          discountRupees: discount / 100,
          items: items.map((item) => ({
            productId: item.productId,
            name: item.nameEn,
            variantLabel: item.variantLabel,
            quantity: item.quantity,
            linePaise: lineTotalPaise(item),
          })),
        }),
      );
      markPurchaseTracked(result.data.orderId);
    }

    clearCart();
    router.push(`/account/orders/${result.data.orderNumber}?placed=1`);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        {/* Step 1 — address */}
        <section className="rounded-xl border border-ink/10 bg-surface p-4">
          <h2 className="mb-3 font-display text-lg text-ink">1. Delivery address</h2>

          {!addingNew && addresses.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <Image
                src="/assets/illustrations/select-location.webp"
                alt=""
                width={96}
                height={96}
                className="h-20 w-20 object-contain"
              />
              <p className="text-sm text-ink/60">Add a delivery address to get started.</p>
            </div>
          )}

          {!addingNew && (
            <div className="space-y-2">
              {addresses.map((addr) => (
                <label
                  key={addr.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${
                    selected?.id === addr.id ? "border-ink bg-ink/5" : "border-ink/15"
                  }`}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={selected?.id === addr.id}
                    onChange={() => {
                      setSelected(addr);
                      setSelectedSlotId(null);
                      // Picking an address is itself a forward action — no
                      // separate "Next" tap needed when it's deliverable.
                      setStep(addr.zoneId ? "slot" : "address");
                    }}
                    className="mt-1"
                  />
                  <span>
                    <span className="block font-medium text-ink">{addr.recipientName}</span>
                    <span className="block text-ink/60">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ""}, {addr.pincode}
                    </span>
                    {addr.zoneId ? (
                      <span className="block text-xs text-ink/50">
                        Delivers in {addr.zoneName} · {formatPaiseShort(addr.deliveryFeePaise ?? 0)} fee
                      </span>
                    ) : (
                      <span className="block text-xs font-medium text-danger">
                        Not deliverable to this address
                      </span>
                    )}
                  </span>
                </label>
              ))}
              <button
                type="button"
                onClick={() => setAddingNew(true)}
                className="text-sm font-medium text-ink/70 underline hover:text-ink"
              >
                + Add a new address
              </button>
            </div>
          )}

          {addingNew && (
            <AddressForm
              onSaved={(address) => {
                setAddresses((prev) => [address, ...prev]);
                setSelected(address);
                setAddingNew(false);
                // Saving a deliverable address is also a forward action.
                setStep(address.zoneId ? "slot" : "address");
              }}
            />
          )}
        </section>

        {/* Step 2 — slot */}
        {(step === "slot" || step === "review") && selected?.zoneId && (
          <section className="rounded-xl border border-ink/10 bg-surface p-4">
            <h2 className="mb-3 font-display text-lg text-ink">2. Delivery slot</h2>
            {loadingSlots ? (
              <p className="text-sm text-ink/60">Loading slots…</p>
            ) : (
              <SlotPicker
                slots={slots}
                selectedSlotId={selectedSlotId}
                onSelect={(id) => {
                  setSelectedSlotId(id);
                  // Picking a slot is itself a forward action — straight to
                  // review instead of a separate "Next" tap.
                  setStep("review");
                }}
              />
            )}
          </section>
        )}

        {/* Step 3 — review */}
        {step === "review" && (
          <section className="rounded-xl border border-ink/10 bg-surface p-4">
            <h2 className="mb-3 font-display text-lg text-ink">3. Order notes</h2>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything we should know? (optional)"
              className="w-full"
            />
          </section>
        )}
      </div>

      {/* Summary */}
      <aside className="h-fit space-y-4 rounded-xl border border-ink/10 bg-surface p-4">
        <h2 className="font-display text-lg text-ink">Order summary</h2>
        <ul className="space-y-2 text-sm">
          {items.map((item) => (
            <li key={`${item.variantId}:${item.cuttingOptionId ?? "none"}`} className="flex justify-between gap-2">
              <span className="text-ink/70">
                {item.quantity} × {item.nameEn} ({item.variantLabel}
                {item.cuttingName ? `, ${item.cuttingName}` : ""}) ·{" "}
                {formatGrams(item.packWeightG * item.quantity)}
              </span>
              <span className="shrink-0 font-medium text-ink">{formatPaiseShort(lineTotalPaise(item))}</span>
            </li>
          ))}
        </ul>

        <div className="flex gap-2">
          <input
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
            placeholder="Coupon code"
            className="h-9 flex-1 rounded-lg border border-ink/15 px-2.5 text-sm uppercase placeholder:normal-case focus:border-ink/40 focus:outline-none"
          />
          <Button type="button" size="sm" variant="secondary" onClick={handleApplyCoupon} disabled={applyingCoupon}>
            Apply
          </Button>
        </div>
        {couponError && <Notice tone="danger">{couponError}</Notice>}
        {coupon && <Notice tone="success">{coupon.code} applied</Notice>}

        <div className="space-y-1.5 border-t border-ink/10 pt-3 text-sm">
          <div className="flex justify-between text-ink/70">
            <span>Subtotal</span>
            <span>{formatPaiseShort(subtotal)}</span>
          </div>
          <div className="flex justify-between text-ink/70">
            <span>Delivery fee</span>
            <span>{selected?.zoneId ? formatPaiseShort(deliveryFee) : "—"}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-success">
              <span>Coupon discount</span>
              <span>−{formatPaiseShort(discount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-ink/10 pt-1.5 text-base font-semibold text-ink">
            <span>Total (Cash on Delivery)</span>
            <span>{formatPaiseShort(total)}</span>
          </div>
        </div>

        <Button
          className="w-full"
          disabled={step !== "review" || !selectedSlotId || placing}
          onClick={handlePlaceOrder}
        >
          {placing ? "Placing order…" : "Place order · Pay on delivery"}
        </Button>
        <p className="text-center text-xs text-ink/50">
          Pay in cash when your order arrives. No card or online payment needed.
        </p>
      </aside>
    </div>
  );
}
