// Single service worker for the rider PWA (scope: /rider — see manifest.webmanifest
// and layout.tsx's registration call). Kept as the one and only SW registration in
// this app so a second registration (e.g. a separate firebase-messaging-sw.js) never
// fights this one for the same scope — Firebase Cloud Messaging is wired through this
// same file instead of a dedicated one.
//
// No fetch handler: this app always needs a live round trip to Supabase, so caching
// responses here would serve stale delivery data. The SW exists purely for
// installability and (optionally) background push.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

let firebaseReady = false;

// The page posts its Firebase config here after registration, once it has read
// NEXT_PUBLIC_FIREBASE_* at build time — a SW file on disk has no access to env
// vars itself. If those vars are absent (the default, local-dev case), the page
// never sends this message and the SW stays a plain installable shell.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "FIREBASE_CONFIG" || firebaseReady) return;
  firebaseReady = true;

  try {
    importScripts(
      "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
      "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js",
    );
    firebase.initializeApp(event.data.config);
    const messaging = firebase.messaging();

    messaging.onBackgroundMessage((payload) => {
      const title = payload.notification?.title ?? "Annai Fish World";
      const body = payload.notification?.body ?? "";
      self.registration.showNotification(title, {
        body,
        icon: "/assets/brand/logo.jpeg",
      });
    });
  } catch {
    // Offline, or the CDN is unreachable — the SW remains installable without push.
  }
});
