"use client";

import { useEffect } from "react";

import { viewItemEvent } from "@/lib/analytics/ecommerce";
import { pushEvent } from "@/lib/analytics/track";

// The product page (src/app/shop/[slug]/page.tsx) is a server component, so
// the GA4 view_item event is fired from this tiny client leaf instead —
// mirrors the pattern RegisterServiceWorker already uses for a server-page/
// client-effect split elsewhere in this app.
export default function ViewItemTracker({
  productId,
  nameEn,
  categoryName,
  priceRupees,
}: {
  productId: string;
  nameEn: string;
  categoryName?: string | null;
  priceRupees: number;
}) {
  useEffect(() => {
    pushEvent(viewItemEvent({ id: productId, name_en: nameEn, categoryName, priceRupees }));
  }, [productId, nameEn, categoryName, priceRupees]);

  return null;
}
