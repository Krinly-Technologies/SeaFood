"use client";

import { useState } from "react";
import { Drawer } from "vaul";

import AddToCartPanel from "@/components/storefront/AddToCartPanel";
import { Button } from "@/components/ui/button";
import { formatPaiseShort } from "@/lib/format";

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

type Props = {
  productId: string;
  slug: string;
  nameEn: string;
  nameTa: string | null;
  variants: Variant[];
  cuttingOptions: CuttingOption[];
  imagePath: string | null;
  isCombo?: boolean;
};

/**
 * Desktop keeps AddToCartPanel inline, as before. On mobile it opens in a
 * bottom sheet instead, triggered by a sticky price bar — the viewport split
 * is a Tailwind class, not matchMedia, to avoid a hydration mismatch (the same
 * technique AdminNav already uses for its own mobile/desktop split).
 */
export default function AddToCartSheet(props: Props) {
  const [open, setOpen] = useState(false);
  const cheapest = props.variants.reduce<Variant | null>(
    (min, v) => (min === null || v.price_paise < min.price_paise ? v : min),
    null,
  );

  return (
    <>
      <div className="hidden lg:block">
        <AddToCartPanel {...props} />
      </div>

      <div className="lg:hidden">
        <div
          className="fixed inset-x-0 bottom-16 z-30 flex items-center justify-between gap-3 border-t border-ink/10 bg-ivory/95 px-4 py-3 backdrop-blur-md"
          style={{ paddingBottom: "max(env(safe-area-inset-bottom), 0px)" }}
        >
          <div>
            <p className="text-xs text-ink/50">From</p>
            <p className="font-display text-lg text-ink">
              {cheapest ? formatPaiseShort(cheapest.price_paise) : "—"}
            </p>
          </div>
          <Button onClick={() => setOpen(true)}>Choose options</Button>
        </div>

        <Drawer.Root open={open} onOpenChange={setOpen}>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-[80] bg-ink/40" />
            <Drawer.Content className="fixed inset-x-0 bottom-0 z-[80] max-h-[85vh] overflow-y-auto rounded-t-2xl bg-ivory p-5 pb-8 outline-none">
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-ink/15" />
              <Drawer.Title className="font-display text-lg text-ink">{props.nameEn}</Drawer.Title>
              <div className="mt-4">
                <AddToCartPanel {...props} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </div>
    </>
  );
}
