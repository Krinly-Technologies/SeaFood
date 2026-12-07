"use client";

import { useEffect } from "react";

import { isFcmConfigured, requestFcmToken } from "@/lib/notifications/fcm-client";
import { createClient } from "@/lib/supabase/client";

/**
 * Silently registers for push once per mount, if (a) Firebase credentials
 * exist in this environment and (b) the service worker is already
 * registered (see RegisterServiceWorker.tsx — there is exactly one SW for
 * the whole rider PWA, and this reuses it rather than registering a second
 * one, per the "no conflicting SW registrations" requirement). Renders
 * nothing — in-app Realtime notifications work regardless of whether this
 * ever succeeds.
 */
export default function PushOptIn() {
  useEffect(() => {
    if (!isFcmConfigured) return;

    requestFcmToken().then((token) => {
      if (!token) return;

      const supabase = createClient();
      supabase.from("push_subscriptions").upsert(
        { token, platform: navigator.userAgent.includes("Mobile") ? "mobile-web" : "web" },
        { onConflict: "token" },
      );
    });
  }, []);

  return null;
}
