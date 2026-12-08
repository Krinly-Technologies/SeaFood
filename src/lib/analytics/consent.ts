"use client";

// A minimal, dependency-free consent gate for Google Consent Mode v2. Nothing
// here is wired to a cookie-scanning vendor (no paid service, per CLAUDE.md) —
// it is a plain accept/decline choice, stored once, that gates every
// ecommerce event this app pushes. See SEO_SETUP.md for the legal caveat:
// this is a baseline, not legal advice on what notice/consent a Chennai D2C
// seafood business needs.

export type ConsentState = "granted" | "denied";

const STORAGE_KEY = "afw-analytics-consent";

export function getStoredConsent(): ConsentState | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(STORAGE_KEY);
  return value === "granted" || value === "denied" ? value : null;
}

export function setStoredConsent(state: ConsentState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, state);

  type Gtag = (...args: unknown[]) => void;
  const w = window as typeof window & { dataLayer?: unknown[]; gtag?: Gtag };
  w.dataLayer = w.dataLayer ?? [];
  const push: Gtag = w.gtag ?? ((...args: unknown[]) => w.dataLayer!.push(args));
  push("consent", "update", {
    ad_storage: state,
    analytics_storage: state,
    ad_user_data: state,
    ad_personalization: state,
  });
}
