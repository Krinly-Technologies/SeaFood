"use client";

import { useEffect } from "react";

// Registered only from the rider layout, scoped to /rider, so the admin portal
// and the public marketing site never pick up this SW. See public/sw.js's header
// for why there is exactly one SW file for the whole rider PWA.
export default function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/rider" })
      .then((registration) => {
        const firebaseConfig = {
          apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
          authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
          messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
          appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
        };

        // Every field must be present — a partially-configured Firebase project
        // fails opaquely later, so treat "some vars set" the same as "none set."
        const hasFullConfig = Object.values(firebaseConfig).every(Boolean);
        if (!hasFullConfig) return;

        const sw = registration.active ?? registration.waiting ?? registration.installing;
        sw?.postMessage({ type: "FIREBASE_CONFIG", config: firebaseConfig });
      })
      .catch(() => {
        // No SW support or registration failed — the rider app still works fully
        // as a normal (non-installable) web page.
      });
  }, []);

  return null;
}
