"use client";

import { ANALYTICS_CONFIGURED } from "./config";
import { getStoredConsent } from "./consent";

// Pushes one ecommerce event object (already shaped by lib/analytics/ecommerce.ts)
// onto window.dataLayer — the one queue both the GTM container and gtag.js read.
// No-ops whenever GTM/GA4 isn't configured, or the visitor hasn't granted
// analytics consent yet, so no event is ever queued before a real opt-in.
export function pushEvent(event: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  if (!ANALYTICS_CONFIGURED) return;
  if (getStoredConsent() !== "granted") return;

  const w = window as typeof window & { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer ?? [];
  w.dataLayer.push(event);
}

const PURCHASE_DEDUP_KEY = "afw-ga4-purchased-orders";
const PURCHASE_DEDUP_LIMIT = 50;

// GA4's own "transaction_id" dedup only works reliably with the GA4 web +
// app dedup window; a customer refreshing /account/orders/[orderNumber]?placed=1
// (or hitting back/forward) must not re-fire `purchase`. Tracked locally
// per-browser, keyed by order id — no server round trip needed.
export function hasTrackedPurchase(orderId: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(PURCHASE_DEDUP_KEY);
    const ids: string[] = raw ? JSON.parse(raw) : [];
    return ids.includes(orderId);
  } catch {
    return false;
  }
}

export function markPurchaseTracked(orderId: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(PURCHASE_DEDUP_KEY);
    const ids: string[] = raw ? JSON.parse(raw) : [];
    const next = [...ids, orderId].slice(-PURCHASE_DEDUP_LIMIT);
    window.localStorage.setItem(PURCHASE_DEDUP_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable (private mode, quota) — worst case a purchase
    // event fires twice, which is far safer than silently dropping it.
  }
}
