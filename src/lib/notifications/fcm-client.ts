"use client";

import { getApps, initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";

// Conditional init, same precedent as GoogleSignInButton.tsx's provider: a
// feature with no credentials in this environment degrades to "not available"
// rather than throwing at import time or crashing the build. None of these are
// in src/lib/env.ts's required schema — they are optional in every phase up to
// and including Phase 4 (see .env.example's Firebase section).
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

export const isFcmConfigured =
  Object.values(firebaseConfig).every(Boolean) && Boolean(vapidKey);

/**
 * Requests notification permission and returns an FCM device token, or `null`
 * if Firebase isn't configured in this environment, the browser doesn't
 * support push, or the person declines the permission prompt. Never throws —
 * every caller's in-app Realtime notifications (see OrderRealtimeInbox.tsx's
 * pattern) already work with no push token at all, so this is purely additive.
 */
export async function requestFcmToken(): Promise<string | null> {
  if (!isFcmConfigured) return null;
  if (!(await isSupported())) return null;

  try {
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    const registration = await navigator.serviceWorker.ready;
    const messaging = getMessaging(app);

    const permission = await Notification.requestPermission();
    if (permission !== "granted") return null;

    return await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  } catch {
    return null;
  }
}
