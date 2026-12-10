"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { ShoppingBag, Minus, Plus, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useFreeDeliveryThreshold } from "@/lib/cart/free-delivery";
import { useCartStore, cartItemCount, cartSubtotalPaise, lineTotalPaise } from "@/lib/cart/store";
import { formatGrams, formatPaiseShort, publicImageUrl } from "@/lib/format";

function FreeDeliveryNudge({ subtotal }: { subtotal: number }) {
  const threshold = useFreeDeliveryThreshold();
  if (threshold === null) return null;

  const remaining = threshold - subtotal;
  if (remaining <= 0) {
    return (
      <p className="rounded-lg bg-gold/10 px-3 py-2 text-xs font-medium text-ink">
        You have unlocked free delivery on this order.
      </p>
    );
  }

  return (
    <p className="rounded-lg bg-ink/5 px-3 py-2 text-xs text-ink/70">
      Add <span className="font-semibold text-ink">{formatPaiseShort(remaining)}</span> more for
      free delivery.
    </p>
  );
}

export function CartButton() {
  const [open, setOpen] = useState(false);
  // Avoids a hydration flash: the persisted cart rehydrates after mount, so the
  // badge renders as empty until then rather than guessing.
  const [mounted, setMounted] = useState(false);
  const items = useCartStore((state) => state.items);

  useEffect(() => {
    const markMounted = () => setMounted(true);
    markMounted();
  }, []);

  const count = mounted ? cartItemCount(items) : 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-current transition hover:bg-ink/5"
        aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`}
      >
        <ShoppingBag className="size-5" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold text-ivory">
            {count}
          </span>
        )}
      </button>
      <CartDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}

// Exported so MobileBottomNav can drive the same drawer from its own cart tab,
// with its own open/close state, instead of duplicating the drawer UI.
export function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = useCartStore((state) => state.items);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  // Portalled to document.body (below) rather than rendered in place, so this
  // overlay can't land inside an ancestor with backdrop-filter/transform —
  // ShopNav's sticky header uses backdrop-blur-md, which otherwise becomes
  // the containing block for `fixed` descendants per spec, shrinking this
  // "full screen" overlay down to the header's own small box.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const markMounted = () => setMounted(true);
    markMounted();
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open || !mounted) return null;

  const subtotal = cartSubtotalPaise(items);

  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <button
        type="button"
        aria-label="Close cart"
        onClick={onClose}
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
      />
      <aside className="absolute inset-y-0 right-0 flex h-full w-full max-w-md flex-col bg-ivory shadow-2xl">
        <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
          <h2 className="font-display text-lg text-ink">Your cart</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-ink/5"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <Image
              src="/assets/illustrations/empty-cart.webp"
              alt=""
              width={112}
              height={112}
              className="h-24 w-24 object-contain"
            />
            <p className="text-sm text-ink/60">Your cart is empty.</p>
            <Button asChild size="sm" onClick={onClose}>
              <Link href="/shop">Browse today&apos;s catch</Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {items.map((item) => {
                const key = `${item.variantId}:${item.cuttingOptionId ?? "none"}`;
                return (
                  <li key={key} className="flex gap-3 border-b border-ink/10 pb-4">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-ink/5">
                      {item.imagePath && (
                        <Image
                          src={publicImageUrl(item.imagePath)}
                          alt={item.nameEn}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                      <p className="text-sm font-medium text-ink">{item.nameEn}</p>
                      <p className="text-xs text-ink/60">
                        {item.variantLabel}
                        {item.cuttingName ? ` · ${item.cuttingName}` : ""}
                      </p>
                      <p className="text-xs text-ink/50">
                        {formatGrams(item.packWeightG * item.quantity)} total
                      </p>
                      <div className="mt-1 flex items-center justify-between">
                        <div className="flex items-center gap-1 rounded-full border border-ink/15">
                          <button
                            type="button"
                            className="flex h-7 w-7 items-center justify-center text-ink/70 hover:text-ink"
                            onClick={() =>
                              setQuantity(item.variantId, item.cuttingOptionId, item.quantity - 1)
                            }
                            aria-label="Decrease quantity"
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="min-w-6 text-center text-sm">{item.quantity}</span>
                          <button
                            type="button"
                            className="flex h-7 w-7 items-center justify-center text-ink/70 hover:text-ink disabled:opacity-40"
                            disabled={item.quantity >= item.maxQuantity}
                            onClick={() =>
                              setQuantity(item.variantId, item.cuttingOptionId, item.quantity + 1)
                            }
                            aria-label="Increase quantity"
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-ink">
                          {formatPaiseShort(lineTotalPaise(item))}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.variantId, item.cuttingOptionId)}
                      className="self-start text-ink/40 hover:text-danger"
                      aria-label="Remove item"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="space-y-3 border-t border-ink/10 px-5 py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink/60">Subtotal</span>
                <span className="font-semibold text-ink">{formatPaiseShort(subtotal)}</span>
              </div>
              <FreeDeliveryNudge subtotal={subtotal} />
              <p className="text-xs text-ink/50">Delivery fee and any coupon are applied at checkout.</p>
              <Button asChild className="w-full" onClick={onClose}>
                <Link href="/checkout">Proceed to checkout</Link>
              </Button>
            </div>
          </>
        )}
      </aside>
    </div>,
    document.body,
  );
}
