"use client";

import { useState } from "react";
import Image from "next/image";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { addToCartEvent } from "@/lib/analytics/ecommerce";
import { pushEvent } from "@/lib/analytics/track";
import { useCartStore, type CartItem } from "@/lib/cart/store";
import { cuttingOptionImage, formatGrams, formatPaiseShort } from "@/lib/format";

type Variant = {
  id: string;
  label: string;
  pack_weight_g: number;
  price_paise: number;
  cleaning_charge_paise: number;
  is_sellable: boolean;
  available_g: number;
  packs_available: number;
};

type CuttingOption = {
  cutting_option_id: string;
  extra_charge_paise: number;
  is_default: boolean;
  name_en: string;
  code?: string | null;
};

export default function AddToCartPanel({
  productId,
  slug,
  nameEn,
  nameTa,
  variants,
  cuttingOptions,
  imagePath,
  isCombo = false,
}: {
  productId: string;
  slug: string;
  nameEn: string;
  nameTa: string | null;
  variants: Variant[];
  cuttingOptions: CuttingOption[];
  imagePath: string | null;
  isCombo?: boolean;
}) {
  const sellableVariants = variants.filter((v) => v.is_sellable);
  const [variantId, setVariantId] = useState(sellableVariants[0]?.id ?? variants[0]?.id ?? "");
  const [cuttingOptionId, setCuttingOptionId] = useState<string | null>(
    cuttingOptions.find((c) => c.is_default)?.cutting_option_id ?? null,
  );
  const [quantity, setQuantity] = useState(1);
  const addItem = useCartStore((state) => state.addItem);

  const variant = variants.find((v) => v.id === variantId) ?? variants[0];
  const cutting = cuttingOptions.find((c) => c.cutting_option_id === cuttingOptionId);

  const maxQuantity = variant ? Math.max(0, variant.packs_available) : 0;
  const unitTotal = variant
    ? variant.price_paise + variant.cleaning_charge_paise + (cutting?.extra_charge_paise ?? 0)
    : 0;

  const canAdd = Boolean(variant?.is_sellable) && maxQuantity > 0;

  function handleAdd() {
    if (!variant || !canAdd) return;

    const item: Omit<CartItem, "quantity"> = {
      variantId: variant.id,
      productId,
      productSlug: slug,
      nameEn,
      nameTa,
      variantLabel: variant.label,
      packWeightG: variant.pack_weight_g,
      unitPricePaise: variant.price_paise,
      cleaningChargePaise: variant.cleaning_charge_paise,
      cuttingOptionId: cutting?.cutting_option_id ?? null,
      cuttingName: cutting?.name_en ?? null,
      cuttingChargePaise: cutting?.extra_charge_paise ?? 0,
      imagePath,
      maxQuantity,
    };

    addItem(item, quantity);
    pushEvent(addToCartEvent({ ...item, quantity }));
    toast.success(`Added ${quantity} × ${variant.label} to cart`);
    setQuantity(1);
  }

  return (
    <div className="space-y-5">
      {variants.length > 1 && (
        <div>
          <p className="mb-2 text-sm font-medium text-ink">Pack size</p>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setVariantId(v.id);
                  setQuantity(1);
                }}
                disabled={!v.is_sellable}
                className={`rounded-full border px-4 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  v.id === variantId
                    ? "border-ink bg-ink text-ivory"
                    : "border-ink/20 text-ink hover:border-ink/40"
                }`}
              >
                {v.label} · {formatPaiseShort(v.price_paise)}
              </button>
            ))}
          </div>
        </div>
      )}

      {cuttingOptions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-ink">Cutting preference</p>
          <div className="flex flex-wrap gap-2">
            {cuttingOptions.map((c) => {
              const thumb = cuttingOptionImage(c.code);
              return (
                <button
                  key={c.cutting_option_id}
                  type="button"
                  onClick={() => setCuttingOptionId(c.cutting_option_id)}
                  className={`flex items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-sm transition ${
                    c.cutting_option_id === cuttingOptionId
                      ? "border-ink bg-ink text-ivory"
                      : "border-ink/20 text-ink hover:border-ink/40"
                  }`}
                >
                  {thumb && (
                    <span className="relative size-7 shrink-0 overflow-hidden rounded-full bg-ivory">
                      <Image src={thumb} alt="" fill sizes="28px" className="object-cover" />
                    </span>
                  )}
                  {c.name_en}
                  {c.extra_charge_paise > 0 ? ` (+${formatPaiseShort(c.extra_charge_paise)})` : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {variant && (
        <p className="text-xs text-ink/50">
          {canAdd
            ? isCombo
              ? `${variant.packs_available} combo pack${variant.packs_available === 1 ? "" : "s"} available today`
              : `${formatGrams(variant.available_g)} available today`
            : "Out of stock for this pack right now"}
        </p>
      )}

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1 rounded-full border border-ink/20">
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center text-ink/70 hover:text-ink disabled:opacity-40"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={!canAdd}
            aria-label="Decrease quantity"
          >
            <Minus className="size-4" />
          </button>
          <span className="min-w-8 text-center text-sm font-medium">{quantity}</span>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center text-ink/70 hover:text-ink disabled:opacity-40"
            onClick={() => setQuantity((q) => Math.min(q + 1, maxQuantity, 50))}
            disabled={!canAdd || quantity >= maxQuantity}
            aria-label="Increase quantity"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <Button className="flex-1" onClick={handleAdd} disabled={!canAdd}>
          {canAdd ? `Add to cart · ${formatPaiseShort(unitTotal * quantity)}` : "Sold out"}
        </Button>
      </div>
    </div>
  );
}
