"use client";

import { useEffect } from "react";

import { isFcmConfigured, requestFcmToken } from "@/lib/notifications/fcm-client";
import { createClient } from "@/lib/supabase/client";

/**
 * Customer-side push opt-in. Registers the same /sw.js the rider PWA uses
 * (see public/sw.js's header) at the default "/" scope — one file, two
 * registration scopes, never two competing service workers. No manifest
 * link is added here, so the marketing site itself stays a normal page, not
 * an installable PWA; only /rider is that.
 */
export default function PushRegistration() {
  useEffect(() => {
    if (!isFcmConfigured || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js")
      .then(() => requestFcmToken())
      .then((token) => {
        if (!token) return;
        const supabase = createClient();
        supabase.from("push_subscriptions").upsert(
          { token, platform: navigator.userAgent.includes("Mobile") ? "mobile-web" : "web" },
          { onConflict: "token" },
        );
      })
      .catch(() => {
        // No push support, no permission, or no Firebase credentials — in-app
        // Realtime notifications on the order page work regardless.
      });
  }, []);

  return null;
}
