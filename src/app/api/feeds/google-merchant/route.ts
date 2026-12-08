import { NextResponse } from "next/server";

import { listMerchantFeedItems } from "@/lib/services/merchant-feed";
import { SITE } from "@/lib/site";

// Google Shopping / Merchant Center RSS 2.0 feed, built live from the same
// published-catalogue query the storefront itself uses — nothing here is
// precomputed or cached in the database, so the feed can never drift from
// what a customer actually sees. Submit this URL in Merchant Center
// (Products → Feeds → add a scheduled fetch) — see SEO_SETUP.md; nothing
// about this route requires a Merchant Center account to exist or build.
export const revalidate = 3600;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const items = await listMerchantFeedItems();

  const itemsXml = items
    .map(
      (item) => `
    <item>
      <g:id>${escapeXml(item.id)}</g:id>
      <title>${escapeXml(item.title)}</title>
      <description>${escapeXml(item.description)}</description>
      <link>${escapeXml(item.link)}</link>
      ${item.imageLink ? `<g:image_link>${escapeXml(item.imageLink)}</g:image_link>` : ""}
      <g:availability>${item.availability}</g:availability>
      <g:price>${item.priceRupees.toFixed(2)} INR</g:price>
      <g:condition>new</g:condition>
      <g:identifier_exists>no</g:identifier_exists>
      ${item.productCategory ? `<g:product_type>${escapeXml(item.productCategory)}</g:product_type>` : ""}
    </item>`,
    )
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(SITE.name)} — product feed</title>
    <link>${escapeXml(SITE.url)}</link>
    <description>${escapeXml(SITE.description)}</description>${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
