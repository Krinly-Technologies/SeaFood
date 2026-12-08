import "server-only";

import { SITE } from "@/lib/site";

// IndexNow (api.indexnow.org) lets Bing (and engines that consume Bing's
// index, e.g. some DuckDuckGo/Yandex results) pull a changed URL within
// minutes instead of waiting for the next crawl. Entirely optional: every
// call below no-ops when INDEXNOW_KEY is unset, per the "missing external
// credentials must never block a build or a request" rule — see
// SEO_SETUP.md for how to generate and set the key.
const ENDPOINT = "https://api.indexnow.org/indexnow";

// IndexNow's spec normally wants the key hosted at https://host/<key>.txt,
// but also accepts a `keyLocation` pointing anywhere on the same host —
// used here instead of a root-level catch-all route, which would risk
// shadowing a real top-level page (/shop, /checkout, ...).
function keyLocation(key: string): string {
  return `${SITE.url}/api/seo/indexnow-key?key=${encodeURIComponent(key)}`;
}

export async function notifyIndexNow(urls: string[]): Promise<void> {
  const key = process.env.INDEXNOW_KEY;
  if (!key || urls.length === 0) return;

  try {
    const host = new URL(SITE.url).host;
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: keyLocation(key), urlList: urls }),
      // Best-effort: a slow/unreachable IndexNow endpoint must never hang an
      // admin save or a deploy script.
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error(`[indexnow] endpoint returned ${response.status} for ${urls.length} URL(s)`);
    }
  } catch (error) {
    console.error("[indexnow] notify failed", error);
  }
}
