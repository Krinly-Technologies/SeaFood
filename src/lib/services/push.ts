import "server-only";

import { createClient } from "@/lib/supabase/server";

// Optional outbound push via the official firebase-admin SDK. Lazily imported
// and initialized only once credentials are actually present — every caller
// (after admin_assign_rider, after a status transition) must be able to call
// this with zero Firebase setup and have it silently no-op, because in-app
// Supabase Realtime (OrderRealtimeInbox.tsx's pattern, and the rider/customer
// equivalents) is the notification channel this app actually depends on; FCM
// is additive, never required. See .env.example's Firebase Admin section.
//
// Token lookup/cleanup goes through admin_list_push_tokens/admin_delete_push_tokens
// (both admin-gated SECURITY DEFINER RPCs — see their definitions) rather than
// src/lib/supabase/admin.ts: CLAUDE.md is explicit that the service-role client
// must never be reachable from a Server Action, and every caller of this module
// is one. The request-scoped client below still carries the signed-in admin's
// session, so RLS and those RPCs' own is_admin() checks apply normally.
let cachedApp: import("firebase-admin/app").App | null | undefined;

async function getAdminApp() {
  if (cachedApp !== undefined) return cachedApp;

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    cachedApp = null;
    return null;
  }

  try {
    const { getApps, initializeApp, cert } = await import("firebase-admin/app");
    cachedApp =
      getApps()[0] ??
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          // .env files store this with literal "\n" sequences, not real newlines.
          privateKey: privateKey.replace(/\\n/g, "\n"),
        }),
      });
  } catch {
    cachedApp = null;
  }

  return cachedApp;
}

/**
 * Best-effort push to every device a profile has registered, sent by the
 * signed-in admin whose action triggered it. Never throws — a missing
 * Firebase credential, a stale token, or a network error here must never
 * fail the caller's actual mutation (assigning a rider, confirming a
 * delivery). Stale tokens Firebase reports as invalid are deleted so they
 * stop being retried.
 */
export async function sendPushToProfile(
  profileId: string,
  notification: { title: string; body: string },
): Promise<void> {
  const app = await getAdminApp();
  if (!app) return;

  const supabase = await createClient();
  const { data: tokens } = await supabase.rpc("admin_list_push_tokens", {
    p_profile_id: profileId,
  });
  if (!tokens || tokens.length === 0) return;

  try {
    const { getMessaging } = await import("firebase-admin/messaging");
    const response = await getMessaging(app).sendEachForMulticast({
      tokens,
      notification,
    });

    const staleTokens = response.responses
      .map((result, i) => (result.success ? null : tokens[i]))
      .filter((token): token is string => token !== null);

    if (staleTokens.length > 0) {
      await supabase.rpc("admin_delete_push_tokens", { p_tokens: staleTokens });
    }
  } catch {
    // Offline, misconfigured credential, or Firebase itself unreachable — the
    // triggering mutation already succeeded; push is strictly best-effort.
  }
}
