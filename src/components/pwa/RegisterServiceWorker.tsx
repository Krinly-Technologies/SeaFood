"use client";

import { useEffect } from "react";

// Registers the same /sw.js the rider PWA uses (see public/sw.js's header
// comment — one file, several independent registrations, never two
// competing service workers) at the default "/" scope, so the whole
// customer-facing site is installable. Unlike PushRegistration, this never
// calls Notification.requestPermission() — that stays an explicit opt-in on
// the order-tracking page, not something sprung on every page load.
export default function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // No SW support or registration failed — the site still works fully
      // as a normal (non-installable) web page.
    });
  }, []);

  return null;
}
