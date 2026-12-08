/**
 * Tells IndexNow (api.indexnow.org) that the whole site may have changed —
 * run once after a production deploy, from your host's post-deploy hook.
 * No-ops with a log line if INDEXNOW_KEY isn't set.
 *
 *   npm run seo:notify-indexnow
 *
 * Catalogue-level changes (a product/category saved in /admin/catalogue)
 * are notified automatically, per-URL, by src/lib/actions/catalogue.ts —
 * this script is only for the broader "a deploy happened" signal. See
 * SEO_SETUP.md.
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

import { notifyIndexNow } from "../src/lib/services/indexnow";
import { SITE } from "../src/lib/site";

async function main() {
  if (!process.env.INDEXNOW_KEY) {
    console.log("[notify-indexnow] INDEXNOW_KEY not set — skipping (see SEO_SETUP.md).");
    return;
  }

  const urls = [SITE.url, `${SITE.url}/shop`, `${SITE.url}/sitemap.xml`];
  await notifyIndexNow(urls);
  console.log(`[notify-indexnow] submitted ${urls.length} URL(s).`);
}

main();
