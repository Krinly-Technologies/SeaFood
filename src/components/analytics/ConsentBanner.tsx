"use client";

import { useState, useSyncExternalStore } from "react";

import { ANALYTICS_CONFIGURED } from "@/lib/analytics/config";
import { getStoredConsent, setStoredConsent } from "@/lib/analytics/consent";

// No live external updates to subscribe to — consent only ever changes via
// this component's own `choose()`, tracked below as local state.
function subscribe() {
  return () => {};
}
function getSnapshot() {
  return ANALYTICS_CONFIGURED && getStoredConsent() === null;
}
// localStorage doesn't exist during SSR; a consistent server snapshot (never
// show the banner) is what useSyncExternalStore needs to avoid a hydration
// mismatch — React then re-checks the real client snapshot right after
// hydration, which is the one place this is allowed to differ safely.
function getServerSnapshot() {
  return false;
}

// Renders only when GTM/GA4 is actually configured AND the visitor has not
// yet made a choice — never shown on a build with no analytics env vars set.
export default function ConsentBanner() {
  const noDecisionYet = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [dismissed, setDismissed] = useState(false);

  if (!noDecisionYet || dismissed) return null;

  function choose(state: "granted" | "denied") {
    setStoredConsent(state);
    setDismissed(true);
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-[90] border-t border-ink/10 bg-ivory p-4 shadow-[0_-4px_16px_-8px_rgba(0,0,0,0.2)] sm:flex sm:items-center sm:justify-between sm:gap-4">
      <p className="text-xs text-ink/70 sm:max-w-md">
        We use cookies to understand how customers use Annai Fish World and improve it. No
        personal data is sold. You can change this choice any time.
      </p>
      <div className="mt-3 flex gap-2 sm:mt-0 sm:shrink-0">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="rounded-full border border-ink/15 px-4 py-2 text-xs font-medium text-ink/70 hover:bg-ink/5"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => choose("granted")}
          className="rounded-full bg-ink px-4 py-2 text-xs font-medium text-ivory hover:bg-ink/90"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
