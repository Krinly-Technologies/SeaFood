import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Defense-in-depth alongside the per-page `robots: { index: false }` meta
// tags already set on every gated route (account/checkout/admin/rider/auth):
// a robots.txt Disallow stops a crawler from even requesting these paths,
// which a noindex meta tag (only seen after a fetch) does not.
export default function robots(): MetadataRoute.Robots {
  // VERCEL_ENV is set automatically by Vercel ("production" | "preview" |
  // "development") — never something to configure per deployment. A preview
  // deployment's own *.vercel.app URL must never be indexed even if a crawler
  // somehow finds it (e.g. linked from a PR comment), so every preview build
  // disallows everything regardless of path.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/admin/*",
        "/rider",
        "/rider/*",
        "/account",
        "/account/*",
        "/checkout",
        "/login",
        "/signup",
        "/forgot-password",
        "/auth",
        "/auth/*",
        "/api",
        "/api/*",
        // Matches "/shop?q=..." AND "/shop?category=x&q=..." (the search
        // form carries a hidden `category` field when searching from inside
        // a category page) — a bare "/shop?q=*" only matches when q is the
        // first query param, which it isn't in that second case.
        "/shop?*q=*",
      ],
    },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
