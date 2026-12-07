"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

// A guest cart, persisted in localStorage so it survives a refresh or a trip
// to sign in. Login is required only at checkout — see src/app/checkout.
export type CartItem = {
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
};

// A product + cutting choice is one line. Two different cuts of the same pack
// are two lines, matching the reservation_items uniqueness rule server-side.
function lineKey(variantId: string, cuttingOptionId: string | null) {
  return `${variantId}:${cuttingOptionId ?? "none"}`;
}

type CartState = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  setQuantity: (variantId: string, cuttingOptionId: string | null, quantity: number) => void;
  removeItem: (variantId: string, cuttingOptionId: string | null) => void;
  clear: () => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      addItem: (item, quantity = 1) => {
        const key = lineKey(item.variantId, item.cuttingOptionId);
        const existing = get().items.find(
          (line) => lineKey(line.variantId, line.cuttingOptionId) === key,
        );

        if (existing) {
          set({
            items: get().items.map((line) =>
              lineKey(line.variantId, line.cuttingOptionId) === key
                ? { ...line, quantity: Math.min(line.quantity + quantity, line.maxQuantity, 50) }
                : line,
            ),
          });
          return;
        }

        set({ items: [...get().items, { ...item, quantity: Math.min(quantity, 50) }] });
      },
      setQuantity: (variantId, cuttingOptionId, quantity) => {
        const key = lineKey(variantId, cuttingOptionId);
        if (quantity <= 0) {
          set({ items: get().items.filter((line) => lineKey(line.variantId, line.cuttingOptionId) !== key) });
          return;
        }
        set({
          items: get().items.map((line) =>
            lineKey(line.variantId, line.cuttingOptionId) === key
              ? { ...line, quantity: Math.min(quantity, line.maxQuantity, 50) }
              : line,
          ),
        });
      },
      removeItem: (variantId, cuttingOptionId) => {
        const key = lineKey(variantId, cuttingOptionId);
        set({ items: get().items.filter((line) => lineKey(line.variantId, line.cuttingOptionId) !== key) });
      },
      clear: () => set({ items: [] }),
    }),
    { name: "afw-cart", storage: createJSONStorage(() => localStorage) },
  ),
);

export function lineTotalPaise(item: CartItem): number {
  return (item.unitPricePaise + item.cleaningChargePaise + item.cuttingChargePaise) * item.quantity;
}

export function cartSubtotalPaise(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + lineTotalPaise(item), 0);
}

export function cartItemCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}
