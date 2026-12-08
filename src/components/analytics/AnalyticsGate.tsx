"use client";

import { usePathname } from "next/navigation";

import AnalyticsScripts, { GtmNoscript } from "@/components/analytics/AnalyticsScripts";
import ConsentBanner from "@/components/analytics/ConsentBanner";

// Admin and rider activity must never be analyzed or tracked (CLAUDE.md-
// adjacent SEO brief requirement) — excluded here at the tag level, not just
// by never calling pushEvent() from those routes. The root layout renders
// this on every page (it's the one layout both /admin and /rider nest under,
// per CLAUDE.md's "modular monolith, one app" rule — there's no separate
// marketing/storefront-only layout to attach this to instead), so the
// exclusion has to happen client-side, by pathname, right here.
export default function AnalyticsGate() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin") || pathname.startsWith("/rider")) return null;

  return (
    <>
      <AnalyticsScripts />
      <GtmNoscript />
      <ConsentBanner />
    </>
  );
}
