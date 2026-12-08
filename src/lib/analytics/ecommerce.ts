// GA4-shaped ecommerce event payloads, built only from catalogue/order data
// that is already public or already the signed-in customer's own (product
// id/name/category, pack label, price, quantity, order id/number, total).
// Never includes a name, phone, email or address — see SEO_SETUP.md's
// "no customer PII" requirement.
import type { CartItem } from "@/lib/cart/store";

export type GaItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_variant?: string;
  price: number;
  quantity: number;
};

function cartLineValue(item: CartItem): number {
  return (item.unitPricePaise + item.cleaningChargePaise + item.cuttingChargePaise) / 100;
}

function cartLineToGaItem(item: CartItem): GaItem {
  return {
    item_id: item.productId,
    item_name: item.nameEn,
    item_variant: item.variantLabel,
    price: cartLineValue(item),
    quantity: item.quantity,
  };
}

export function viewItemEvent(product: {
  id: string;
  name_en: string;
  categoryName?: string | null;
  priceRupees: number;
}) {
  return {
    event: "view_item",
    ecommerce: {
      currency: "INR",
      value: product.priceRupees,
      items: [
        {
          item_id: product.id,
          item_name: product.name_en,
          ...(product.categoryName ? { item_category: product.categoryName } : {}),
          price: product.priceRupees,
          quantity: 1,
        } satisfies GaItem,
      ],
    },
  };
}

export function addToCartEvent(item: CartItem) {
  return {
    event: "add_to_cart",
    ecommerce: {
      currency: "INR",
      value: cartLineValue(item) * item.quantity,
      items: [cartLineToGaItem(item)],
    },
  };
}

export function removeFromCartEvent(item: CartItem) {
  return {
    event: "remove_from_cart",
    ecommerce: {
      currency: "INR",
      value: cartLineValue(item) * item.quantity,
      items: [cartLineToGaItem(item)],
    },
  };
}

export function beginCheckoutEvent(items: CartItem[], valueRupees: number) {
  return {
    event: "begin_checkout",
    ecommerce: {
      currency: "INR",
      value: valueRupees,
      items: items.map(cartLineToGaItem),
    },
  };
}

export function addShippingInfoEvent(items: CartItem[], valueRupees: number, shippingTier: string) {
  return {
    event: "add_shipping_info",
    ecommerce: {
      currency: "INR",
      value: valueRupees,
      shipping_tier: shippingTier,
      items: items.map(cartLineToGaItem),
    },
  };
}

// `purchase` fires the moment a COD order is *placed*, not when cash is
// actually collected on delivery (collection happens later, at the door, and
// is reconciled separately in /admin/settlements — this codebase has no
// online payment gateway to confirm funds at order time; see CLAUDE.md on
// Razorpay being Phase 4+ work). The `payment_method: "cod"` parameter lets
// GA4 reports segment this from any future online-paid order rather than
// silently treating every `purchase` as collected revenue. A cancelled COD
// order (src/lib/actions/orders.ts's cancelMyOrder) does NOT currently fire a
// matching GA4 `refund` event to back the value out — a known gap, not
// implemented in this pass; see SEO_SETUP.md.
export function purchaseEvent(input: {
  orderId: string;
  orderNumber: string;
  valueRupees: number;
  shippingRupees: number;
  discountRupees: number;
  items: { productId: string; name: string; variantLabel: string; quantity: number; linePaise: number }[];
}) {
  return {
    event: "purchase",
    ecommerce: {
      transaction_id: input.orderNumber,
      currency: "INR",
      value: input.valueRupees,
      shipping: input.shippingRupees,
      payment_method: "cod",
      ...(input.discountRupees > 0 ? { discount: input.discountRupees } : {}),
      items: input.items.map((item) => ({
        item_id: item.productId,
        item_name: item.name,
        item_variant: item.variantLabel,
        price: item.linePaise / 100 / item.quantity,
        quantity: item.quantity,
      })) satisfies GaItem[],
    },
  };
}
