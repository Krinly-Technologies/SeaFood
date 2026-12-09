# SEO_SETUP.md — Annai Fish World

What's code-complete, what still needs a real external account/credential,
and the launch checklist + 90-day hyperlocal plan. See `CLAUDE.md` for the
architectural rules this work respected (modular monolith, Postgres as the
auth boundary, no paid infrastructure in Phase 1–3) and `PLAN.md`'s "SEO &
discoverability" entry for the itemized change list.

## 0. Business context (source of truth)

- **Current brand:** Annai Fish World (`src/lib/site.ts`'s `SITE.name`)
- **Historical name:** Annai Fish World (`SITE.historicalName` — kept visible
  in copy and as `alternateName` in structured data, never silently dropped,
  so a customer who still knows the old name can find and recognize the
  business)
- **Domain:** `https://annaifishworld.com`
- **Address:** No. RM +5F2, Mambakkam - Medavakkam Main Rd, Mambakkam,
  Chennai, Tamil Nadu 600127 (`SITE.address`)
- **Phone:** +91 99400 53333
- **Delivery limit:** strictly within 5 km of the store (`SITE.deliveryRadiusKm`)
  — the real, contractual outer limit stated by the business, not a claim
  this pass can verify point-by-point; actual serviceability per address is
  whatever the real `delivery_zones` rows say, checked live at checkout.
- **Payment:** Cash on Delivery only.

All of the above now lives in one place (`src/lib/site.ts`) and flows into
metadata, JSON-LD and `/delivery-areas` from there — there is no second,
drifting copy of the business's name/address/phone anywhere else in the
codebase (confirmed by a repo-wide grep for the old domain and old brand
name turning up zero remaining references outside this file's own history).

## 1. What's already done (code-level, verified by `npm run build`)

- **Sitemap** (`src/app/sitemap.ts`): dynamic, reads `categories`/`products`
  directly from Supabase at request time. Lists `/`, `/shop`, every active
  category at `/shop/category/[slug]`, every active+available product at
  `/shop/[slug]`, with `lastModified` from each row's real `updated_at`. No
  manual edit is needed when the catalogue changes — a new product published
  in `/admin/catalogue` appears in the sitemap on its next read.
  - **Known limitation**: a product's `updated_at` only bumps when the
    `products` row itself changes — adding a new photo or pack to an
    otherwise-unchanged product does not bump it. Accepted for now; revisit
    with a trigger if staleness becomes a real problem.
- **Robots** (`src/app/robots.ts`): disallows `/admin`, `/rider`, `/account`,
  `/checkout`, `/login`, `/signup`, `/forgot-password`, `/auth`, `/api`, and
  filtered search URLs (`/shop?*q=*` — matches `q` in any query position, so
  it also catches `/shop?category=x&q=...`, not just `q` as the first param),
  in addition to the per-page `noindex` meta tags already on every one of
  those routes. `/shop?category=x` (the old pre-dedicated-page filter link,
  no longer linked internally but still reachable) now canonicalizes onto
  `/shop/category/x` instead of the generic `/shop`.
- **Canonical URLs & metadata**: `/shop`, `/shop/category/[slug]` and
  `/shop/[slug]` all set a canonical `<link>`, a real description (admin
  override → content fallback, truncated to a safe length by
  `src/lib/seo.ts`'s `metaDescription()`), and OpenGraph/Twitter tags with a
  real product image where one exists.
- **Structured data (JSON-LD)**, all built from real data, nothing
  fabricated: `Organization` + `WebSite` (with a real `SearchAction` against
  `/shop?q=`) + `Store` on every page (root layout); `Product`/`Offer`
  (real price, real live-stock-derived availability) + `BreadcrumbList` on
  `/shop/[slug]`; `BreadcrumbList` on `/shop/category/[slug]`.
- **Admin SEO overrides**: `/admin/catalogue` → a product or category's
  "Search appearance" fields let you set a `meta_title`/`meta_description`
  that overrides the generated default. Both optional — leaving them blank
  falls back to the real name/description.
- **Category landing pages**: `/shop/category/[slug]` is a real, indexable
  route (previously category browsing was `/shop?category=slug`, a query
  string with nothing to index). The category pills on `/shop` now link
  there directly.
- **`/checkout`** now carries `noindex`, closing the one gap found in an
  otherwise-complete per-page `noindex` sweep.
- **Image/LCP**: the first 4 product-grid images and the product-detail hero
  image load with `priority`.
- **GA4/GTM ecommerce tracking** (`src/lib/analytics/`,
  `src/components/analytics/`): fully built and wired, but **inert with
  `NEXT_PUBLIC_GTM_ID`/`NEXT_PUBLIC_GA4_MEASUREMENT_ID` unset** — no script
  loads, nothing is ever queued. See section 2 for the two env vars and what
  happens once they're set. Fires `view_item`, `add_to_cart`,
  `begin_checkout`, and `purchase` (deduplicated client-side per order id, in
  `localStorage`) from real product id/name/category/price/quantity and
  order id/number/total only — never a customer name, address, phone or
  email. Gated behind a consent banner (`ConsentBanner.tsx`) using Google
  Consent Mode v2 (`ad_storage`/`analytics_storage`/... default `"denied"`
  until the visitor accepts); no event is ever pushed to `dataLayer` before
  that.
- **IndexNow** (`src/lib/services/indexnow.ts`): fully built and wired, but
  inert with `INDEXNOW_KEY` unset. `saveProduct`/`saveCategory` in
  `src/lib/actions/catalogue.ts` notify the product/category URL plus the
  sitemap on every active save, fire-and-forget (never blocks or fails the
  admin save). `npm run seo:notify-indexnow` notifies the homepage/`/shop`/
  sitemap after a deploy — wire it into your host's post-deploy hook. The key
  is served at a dynamic `keyLocation` (`/api/seo/indexnow-key?key=...`)
  rather than the conventional `/<key>.txt` root file, which IndexNow's own
  spec explicitly allows — this avoids a catch-all route that could shadow a
  real page.
- **Google Merchant Center feed** (`/api/feeds/google-merchant`): live now,
  needs no code to work — generates a Google Shopping RSS 2.0 feed from the
  same published-catalogue query the storefront itself uses, on every
  request (`revalidate = 3600`). No GTIN/MPN/brand is fabricated —
  `g:identifier_exists` is set to `no` instead, which Merchant Center accepts
  for products without a manufacturer identifier. Still needs a real
  Merchant Center account to register the feed URL in — see section 2.
- **Google/Bing verification meta tags**: `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
  / `NEXT_PUBLIC_BING_SITE_VERIFICATION` env vars, read into
  `metadata.verification` in `src/app/layout.tsx`. Omitted entirely from the
  page (not rendered empty) when unset.
- **Brand rename, domain move, and real address** carried through
  everywhere: `SITE.name` is now "Annai Fish World" (matching the PWA
  manifest, which already said this — the one inconsistency flagged in the
  prior pass), `SITE.historicalName` ("Annai Fish World") is kept visible in
  the founder-story copy and as `alternateName` in `Organization`/`Store`
  JSON-LD, the canonical domain is `https://annaifishworld.com`, and the
  real street address/pincode given for this business is in
  `localBusinessJsonLd()`'s `PostalAddress` (not fabricated — supplied
  directly for this business). A repo-wide grep confirms zero remaining
  `annaifishstall.com` or stray "Annai Fish World"-as-primary-name references
  in code.
- **New `/delivery-areas` page**: real, indexable, in the sitemap. Pulls the
  store's actual address/phone (`store_profile`), actual opening hours
  (`store_hours`) and actual active delivery zones (`delivery_zones`) live
  from the database via the already-existing, public-RLS-readable service
  functions in `src/lib/services/delivery.ts` — nothing on this page is a
  second, hand-maintained copy of data that already lives in the database.
  Carries a `Store` JSON-LD block enriched with real `geo` coordinates (once
  the admin sets the store's actual pin in `/admin/settings` — see
  `store_location()`) and real `openingHoursSpecification` — the one page in
  the app where that richer data is safe to include without making every
  page depend on a database round trip for an optional JSON-LD field (the
  root-layout `Store` JSON-LD on every other page deliberately omits `geo`
  for that reason).
- **Temporarily out-of-stock products stay indexable**: `getStorefrontProduct`
  and `sitemap.ts` previously filtered on `is_available`, so a product that
  sold out for the day (very common for daily-catch seafood) 404'd and
  dropped out of the sitemap until restocked — a real, repeating indexability
  bug for exactly this kind of business. Fixed to filter only on `is_active`
  (a genuine catalogue removal); the existing `is_sellable`/`OutOfStock`
  logic in `AddToCartPanel`/`productJsonLd` already shows "sold out" and
  `https://schema.org/OutOfStock` correctly, so the page now just stays live
  through a sellout instead of disappearing.
- **IndexNow now also covers unpublish, slug changes, and bulk daily-catch
  publishing**: `saveProduct`/`saveCategory` notify on every save regardless
  of `is_active` (an unpublish is as real a content change as a publish), a
  slug rename notifies both the old and new URL so the old one doesn't sit
  stale in Bing's index, and the daily-catch bulk publish/unpublish actions
  (`togglePublish`, `publishSelected` in `src/lib/actions/inventory.ts`) now
  notify every affected product URL too.
- **Preview-domain indexing prevention**: `robots.ts` checks Vercel's own
  `VERCEL_ENV` (set automatically, nothing to configure) and returns a
  blanket `Disallow: /` whenever a build isn't `"production"` — a preview
  deployment's `*.vercel.app` URL can never be crawled/indexed even if
  someone links it.
- **GA4/GTM never loads on `/admin/*` or `/rider/*`**, not just "never fires
  an event there": `AnalyticsGate.tsx` checks the pathname client-side and
  renders nothing on those routes, so the GTM/GA4 script tag itself (and the
  consent banner) is absent, not merely silent.
- **`payment_method: "cod"` on the GA4 `purchase` event** — see section 2's
  GA4 entry for why this matters and what's still a known, undone gap
  (a cancelled order doesn't currently back out a matching `refund` event).

### Verification state of this pass

`npm run typecheck`, `npm run lint`, and `npm run build` all pass clean.
`npm run test` (integration tests against real local Postgres) and
`npm run test:e2e` could **not** be run in the environment this pass was
done in — Docker Desktop was not running, and `npx supabase start` requires
it. Run `npm run db:start && npm run db:reset && npm run env:local && npm run
test && npm run test:e2e` once Docker is available, before deploying — this
is a real verification gap, not a "probably fine."

## 2. What still needs a real account/credential (not implemented here)

Everything below needs a real ID, key, or verified domain that only you can
obtain — once you have it, these are the exact steps; no further code
changes are needed for any of them (all the wiring above is already live and
waiting on the env var/account).

### Google Search Console

1. Go to <https://search.google.com/search-console>, add property
   `https://annaifishworld.com` (domain property, not URL-prefix, so it
   covers `www` and non-`www` and all paths).
2. Verify via DNS: Search Console gives you a TXT record
   (`google-site-verification=...`) to add at your DNS provider for
   `annaifishworld.com`. Add it, wait for propagation, click Verify. —
   **or**, if you'd rather not touch DNS, use Search Console's "HTML tag"
   verification method instead: it gives you a value to set as
   `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` (see `.env.example`) — no DNS
   change, no further code change, the meta tag is already wired.
3. Submit the sitemap: Sitemaps → "Add a new sitemap" → `sitemap.xml`
   (resolves to `https://annaifishworld.com/sitemap.xml`).

### Bing Webmaster Tools

1. <https://www.bing.com/webmasters> → add site → you can import directly
   from a verified Google Search Console property (one click, no new DNS
   record), or verify independently via the meta-tag method — set
   `NEXT_PUBLIC_BING_SITE_VERIFICATION` (already wired).
2. Submit `https://annaifishworld.com/sitemap.xml` the same way.

### IndexNow (push updates to Bing/others immediately on publish)

Code is done (section 1) — this is just generating and setting the key:

1. Generate a key at <https://www.bing.com/indexnow> (or pick any string
   yourself — it isn't a secret, just a shared token proving domain
   control).
2. Set `INDEXNOW_KEY` in your production environment.
3. That's it — `saveProduct`/`saveCategory` notify automatically from then
   on, and `npm run seo:notify-indexnow` is available for a post-deploy hook.
4. Per the brief: this deliberately never calls Google's Indexing API for
   ordinary product pages — that API is reserved for job postings and
   livestream pages, and IndexNow (Bing-ecosystem) is the correct mechanism
   for everything else.

### Google Merchant Center + free product listings

The feed route is done and live (section 1) — Merchant Center itself must
still exist, and needs real shipping/return policy text:

1. Set up <https://merchants.google.com>, verify + claim the domain (reuses
   the same Search Console verification above).
2. Business information: enter your real shipping policy (COD only,
   delivery-slot based — do not claim same-day/instant delivery if your
   actual slots don't guarantee it) and your real return policy for
   perishable seafood (whatever it actually is; this file does not invent
   one for you).
3. Products → Feeds → add a feed by URL:
   `https://annaifishworld.com/api/feeds/google-merchant`. Set a daily
   scheduled fetch.
4. First products can take a few days to be approved/reviewed by Google.

### GA4 / Google Tag Manager

Code is done (section 1) — this is just setting the ID(s):

1. Set `NEXT_PUBLIC_GTM_ID` (if using a GTM container — the usual setup) or
   `NEXT_PUBLIC_GA4_MEASUREMENT_ID` (for a direct gtag.js integration with no
   GTM container). Setting `NEXT_PUBLIC_GTM_ID` is enough if GA4 is
   configured to fire from inside that container — the direct-gtag path only
   loads when `NEXT_PUBLIC_GTM_ID` is unset, so the two never double-load.
2. In GTM (if used), build the GA4 tag using the standard
   "Ecommerce" event trigger reading `event` + the `ecommerce` object already
   pushed to `dataLayer` by `src/lib/analytics/ecommerce.ts` — the event
   names (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`) and
   payload shape already match GA4's own standard ecommerce schema, so no
   custom mapping should be needed.
3. Verify in GA4 DebugView against a real test order: add a product to
   cart → `add_to_cart`; open checkout → `begin_checkout`; place the order →
   `purchase` with the real order total and items, `transaction_id` = the
   order number.
4. Confirm `/admin/*` and `/rider/*` never fire an event — they don't import
   anything from `src/lib/analytics/`, so there's nothing to verify beyond
   confirming no stray import creeps in later.
5. The consent banner (section 1) is a baseline accept/decline notice, not a
   reviewed legal opinion — if a fuller cookie/privacy policy page or a more
   detailed consent-management setup is legally required for this business,
   that's a decision for you (or counsel), not something this pass could
   determine.
6. **COD vs. collected revenue**: `purchase` fires when the order is placed,
   carrying `payment_method: "cod"` so you can filter/segment it in GA4
   reports — it is NOT a signal that cash was actually collected (that only
   happens at the door, reconciled later in `/admin/settlements`). If a
   customer cancels, no matching GA4 `refund` event is fired to back the
   value out — a known, undone gap. If this distinction matters for your
   reporting, either build that refund-event wiring later, or treat GA4
   revenue here as "orders placed," and `/admin/settlements`'s own numbers
   as the real collected-cash source of truth.

### Rich Results Test / PageSpeed Insights (manual, ongoing)

- <https://search.google.com/test/rich-results> — paste
  `https://annaifishworld.com/shop/<any-real-product-slug>` once deployed;
  confirm `Product` and `BreadcrumbList` are detected with no errors.
- <https://pagespeed.web.dev> — run against the homepage, `/shop`, and a
  product page after deployment; the GSAP-animated homepage in particular is
  worth a second look for CLS/INP once real production data exists (this
  pass did not change the homepage's animation code).

## 3. Launch checklist

- [ ] DNS TXT record added for Search Console; property verified.
- [ ] Sitemap submitted in Search Console and Bing Webmaster.
- [ ] `robots.txt` reachable at the production domain and matches what's in
      this repo (check after deploy — it's dynamically generated, so verify
      against the real `NEXT_PUBLIC_SITE_URL`, not a cached preview domain).
- [ ] No preview/staging Vercel domain is indexed — `robots.ts` already
      blocks every non-`"production"` `VERCEL_ENV` automatically; confirm
      after deploy that the production build itself actually reports
      `VERCEL_ENV=production` (it's Vercel-set, not something to configure).
- [ ] Admin has set the real store pin and real opening hours in
      `/admin/settings`, so `/delivery-areas`'s `geo`/
      `openingHoursSpecification` JSON-LD isn't empty.
- [ ] `INDEXNOW_KEY` set in production (notify logic is already wired).
- [ ] `NEXT_PUBLIC_GTM_ID` or `NEXT_PUBLIC_GA4_MEASUREMENT_ID` set in
      production; ecommerce events verified firing in GA4 DebugView against
      a real test order (consent banner + event wiring is already live).
- [ ] Merchant Center account verified, feed live, first products approved
      (can take several days after first submission).
- [ ] Rich Results Test passes with zero errors on a real product page.
- [ ] PageSpeed Insights run on mobile for `/`, `/shop`, one product page.

## 4. Local competitor & keyword research (grounded, with caveats)

Web search found **no confirmed existing fish/seafood retailer physically
located in Mambakkam or Medavakkam itself** — the closest real, named leads
were a seller in Madipakkam ("Fish Your Door Steep," a few km away, opening
hours ~9 AM, 14 years in business per its own listing) and general city-wide
online fish delivery services (e.g. aggregated via Swiggy Instamart) that
list Medavakkam/Mambakkam among the areas they _say_ they cover, with no
independent confirmation of actual service quality or real delivery radius
there. This is a genuine opportunity, not a fabricated one: if there is truly
no established local fish shop with its own strong Google Business Profile
right in Mambakkam, a well-optimized GBP listing for this business has real
room to take the local three-pack with comparatively little direct
competition — but this should be confirmed by actually checking Google Maps
with a pin dropped on Mambakkam before relying on it, since web search cannot
see live Maps pack results. ([Fish Your Door Steep](https://m.indiamart.com/fishyour-doorsteep), [Instamart Chennai seafood](https://swiggy.com/instamart/city/chennai/sc/meat-and-seafood/fish-and-seafood-640aba5ebd8e7c09d2eb1372))

**Nearby localities** search confirms as real, named places within the
general Mambakkam/Medavakkam area (exact distances mostly unconfirmed by any
single authoritative source — verify against an actual map before using any
of these as a hard "within 5 km" claim): Medavakkam, Sithalapakkam (~2.3 km
from Perumbakkam per one source), Perumbakkam, Sembakkam, Vengaivasal,
Keelkattalai, Madipakkam, Pallikaranai, Nanmangalam (~6.4 km from
Perumbakkam — likely _outside_ a 5 km radius from Mambakkam, flagged here so
it is NOT used as a delivery-area claim). ([Perumbakkam overview](https://squareyards.com/vengaivasal-in-chennai-overview-4153), [Medavakkam, Wikipedia](https://en.wikipedia.org/wiki/Medavakkam))

**No reliable source directly compares GBP's "Fish Market," "Seafood
Market," and "Fish Store" categories against each other** — Google's own
guidance is simply "the most specific category that describes the whole
business," and category availability varies by listing. Practical
recommendation, not a verified ranking fact: pick whichever of **"Fish &
Seafood Market"** or **"Fish Store"** is offered for this listing (check
which the GBP category picker actually surfaces — results vary) as primary,
with "Seafood Market" as secondary if available; never "Seafood
Restaurant"/"Fish & Chips Restaurant" (this is counter retail with delivery,
not a dine-in or takeaway food business — a mismatched category is a
contributing factor flagged by SEO guides for weak local rankings even
though no source gave a precise penalty). ([Google's own category guidance](https://support.google.com/business/answer/7249669), [BrightLocal category guide](https://www.brightlocal.com/learn/google-business-profile-categories/))

No fabricated search-volume, ranking position, or review-count numbers
appear anywhere in this file — none were found by search, and none are
invented here.

## 5. Keyword-to-page mapping

Grounded in the real catalogue, the real 5 km limit, and the research above
— not a guessed volume table.

| Search intent                                                        | Target page                                                                                                                                  |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| "fish shop near me" / "fish shop Mambakkam" (local, high intent)     | `/delivery-areas` (new) and the homepage `/`                                                                                                 |
| "fresh fish online" / "buy fish online Chennai"                      | `/shop`                                                                                                                                      |
| "fresh prawns" / "prawns online Chennai"                             | `/shop/category/[prawns-slug]`                                                                                                               |
| "fresh crab" / "nandu online order"                                  | `/shop/category/[crab-slug]`                                                                                                                 |
| A specific species, English or Tamil (e.g. "seer fish," "vanjaram")  | `/shop/[product-slug]` for that product                                                                                                      |
| "fish home delivery Mambakkam" / "seafood delivery near me"          | `/delivery-areas`                                                                                                                            |
| "meen kadai" / மீன் கடை (Tamil/transliterated brand-adjacent search) | Homepage `/` (carries `SITE.historicalName` as `alternateName`)                                                                              |
| Someone searching the old name, "Annai Fish World"                   | Homepage `/` and `Organization` JSON-LD's `alternateName` (already wired) — not a dedicated page, since that would read as duplicate content |

**Every one of these pages already exists and already has real metadata** —
this mapping is what to write _content_ for (section 9's 90-day plan), not a
list of pages still to build.

## 6. Google Business Profile — preparation checklist

(Separate from the website; improves the Maps/local-pack side of search.
**Claim and optimize the existing listing if one already exists under either
name — never create a second, duplicate listing**, which Google's own
guidelines treat as a policy violation and can get both listings suspended.)

- **Business name is now resolved, not an open decision**: public-facing
  branding is "Annai Fish World" everywhere (website, GBP, social) —
  `src/lib/site.ts` is the single source of truth. Mention "formerly Annai
  Fish Stall" in the GBP description's first sentence (not in the name
  field itself — GBP's naming policy disallows keyword-stuffed or
  qualifier-laden business names) so a search for the old name still
  surfaces this listing via Google's own description-text matching.
- **Category**: see section 4's research — "Fish & Seafood Market" or "Fish
  Store" (whichever this listing's category picker actually offers) as
  primary; never "Seafood Restaurant."
- **Address**: exactly as in `SITE.address` — No. RM +5F2, Mambakkam -
  Medavakkam Main Rd, Mambakkam, Chennai, Tamil Nadu 600127. Must match
  every other listing byte-for-byte (see section 7).
- **Service area**: set the real 5 km radius or the specific localities it
  actually reaches — GBP lets you either draw a radius or list specific
  areas; prefer listing the real, confirmed-nearby localities from section 4
  (Medavakkam, Perumbakkam, Sembakkam, etc. — verify each against an actual
  map first) over a geometric radius, since GBP's own service-area feature
  is more forgiving of real named places than an abstract circle.
- **Website link**: `https://annaifishworld.com`; "Order online" action
  link → `https://annaifishworld.com/shop`.
- **Photos**: real storefront/product photography, the same assets already
  going into `product_images`/`storefront-images` — reuse, don't
  separately commission.
- **Posts/updates**: link to `/shop`, specific category pages
  (`/shop/category/[slug]`), and `/delivery-areas` — all three are now real,
  indexable URLs worth sending GBP traffic to.
- **Reviews**: respond to real reviews only — never seed, buy or fabricate
  reviews or ratings (also why no `AggregateRating`/`Review` JSON-LD was
  added to the `Product` schema in this pass — there is no real review data
  yet to source it from). A simple response template for a positive review:
  thank by first name if given, name one real detail from their order if
  mentioned, invite them back. For a negative review: acknowledge
  specifically, apologize without excuse, state a concrete fix, invite them
  to call `SITE.phoneDisplay` directly — never argue publicly.
- **Weekly updates**: a Monday "today's catch" post referencing whatever is
  actually live in `/admin/catalogue` that week — genuinely new content each
  time, not a templated repeat.
- **Geo-grid measurement**: GBP itself has no built-in geo-grid ranking
  tool; a third-party rank-tracking tool (e.g. Local Falcon, referenced in
  section 4's research) can show ranking position at multiple points across
  the 5 km radius — this is a paid, optional tool, not something this pass
  sets up, per the "no paid SEO subscriptions" constraint; manual periodic
  incognito-search checks from a few points within the radius are the
  zero-cost alternative.

## 7. Local citations checklist

List the business, with identical name/address/phone across every listing
(this is "NAP consistency" — the single biggest lever for local-pack
rankings per every local-SEO source, more impactful than any one citation
site by itself), on: Google Business Profile (above), Justdial, Sulekha,
IndiaMART (if applicable to a B2C seafood retailer), Facebook Page,
Instagram bio link, Zomato/Swiggy if ever listed there for discovery (even
without using them for fulfillment). Use exactly:

- Name: Annai Fish World
- Address: No. RM +5F2, Mambakkam - Medavakkam Main Rd, Mambakkam, Chennai,
  Tamil Nadu 600127
- Phone: +91 99400 53333

on every single listing, byte-for-byte identical — a citation with even a
minor formatting difference (e.g. "Ph:" vs "+91", abbreviated vs. full
address) measurably dilutes the NAP-consistency signal.

## 8. Before/after SEO audit

| Area                                       | Before this pass                                                                                 | After                                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Domain                                     | `annaifishstall.com` (mismatched with the PWA manifest's "Annai Fish World")                     | `annaifishworld.com`, consistent everywhere                                                                 |
| Brand name                                 | Inconsistent ("Annai Fish World" in page titles/JSON-LD, "Annai Fish World" in the PWA manifest) | Resolved: "Annai Fish World" everywhere, "Annai Fish World" preserved as `alternateName`/founder-story copy |
| Address in structured data                 | Generic "Chennai, Tamil Nadu," no street address                                                 | Real street address + pincode in `PostalAddress`                                                            |
| Geo coordinates / opening hours in JSON-LD | None                                                                                             | Present on `/delivery-areas`, sourced live from the database, never fabricated                              |
| Category browsing                          | Query-string only (`/shop?category=`), nothing distinct to index                                 | Dedicated, crawlable `/shop/category/[slug]` pages                                                          |
| Out-of-stock products                      | 404'd and vanished from the sitemap on every sellout                                             | Stay live and indexed; only a real catalogue removal 404s                                                   |
| Hyperlocal landing page                    | None                                                                                             | `/delivery-areas` — real zones, real hours, real address, directions link                                   |
| `robots.txt`                               | No preview-domain protection                                                                     | Blocks all crawling on any non-production Vercel environment                                                |
| GA4/GTM                                    | Not implemented                                                                                  | Fully wired, consent-gated, PII-free, excluded from `/admin`/`/rider`, inert until an ID is set             |
| IndexNow                                   | Not implemented                                                                                  | Wired for create/update/unpublish/rename/bulk-publish, inert until a key is set                             |
| Merchant Center feed                       | Not implemented                                                                                  | Live now at `/api/feeds/google-merchant`, no fabricated identifiers                                         |
| Search Console/Bing verification           | Hardcoded, no mechanism                                                                          | Configurable via two env vars                                                                               |

## 9. 90-day hyperlocal organic growth & keyword plan

No fabricated search-volume numbers below — this is a content/structure
priority plan grounded in the real catalogue, the real 5 km delivery limit,
and section 4's (caveated) local research, not a keyword-volume report.

**Days 1–30 — foundation, indexing, and the hyperlocal page**

- Get indexed (sections 1–3) before anything else; content published before
  indexing is live is wasted effort.
- Fill in `/delivery-areas`'s real data: confirm the admin has set the real
  store pin (`/admin/settings` → feeds `store_location()`) and real opening
  hours (`store_hours`) so that page's `geo`/`openingHoursSpecification`
  JSON-LD is populated, not empty.
- Claim/verify the Google Business Profile (section 6) — this matters more
  for "near me" / local-pack visibility than any on-page change below.
- Ensure every active category has a real, non-generic `meta_description`
  via the admin field, written around how a real customer searches: "fish
  shop Mambakkam", "fresh fish near me", "buy prawns online Chennai", "crab
  delivery Mambakkam", plus Tamil/transliterated equivalents (மீன் கடை,
  "meen kadai Mambakkam") as they fit naturally into `name_ta`/
  `description_ta` — not stuffed.
- Write a real, specific `meta_description` for every top-selling product
  (highest order volume — check `/admin/analytics`), not just categories.

**Days 31–60 — structural depth, still hyperlocal**

- Expand `/delivery-areas`'s copy with real, verified detail on each nearby
  locality actually within the 5 km radius (confirm each against an actual
  map first — section 4 flagged Nanmangalam as likely _outside_ 5 km; don't
  repeat that mistake with any other name) — real, distinct content per
  locality mentioned, never a mass-produced near-duplicate page per suburb.
- Add FAQ content addressing real recurring customer questions (cutting
  options explained, net-vs-gross weight, delivery slot mechanics, COD, the
  5 km limit itself — "do you deliver to X?") — genuinely useful content
  Google rewards, and several of these the app's UI already explains inline
  (e.g. the net/gross weight note on the product page) and could be
  expanded into a dedicated, linkable FAQ section.
- Internal linking: make sure every category links to its best-selling
  products and vice versa (the "You may also like"/"Frequently bought
  together" rails already do some of this), and that `/delivery-areas` is
  linked from the footer (done) and ideally the homepage too.

**Days 61–90 — measurement and iteration**

- With GA4 live (section 2), identify which organic landing pages actually
  convert to `begin_checkout`/`purchase`, not just traffic — prioritize
  further content investment on categories/products that convert, not just
  ones that get clicks. Remember `purchase` here means "order placed,"
  not "cash collected" (section 2's GA4 entry).
- Review Search Console's "Queries" report for real impressions/clicks data
  (the first real, non-fabricated keyword data this plan will have) and
  adjust `meta_title`/`meta_description` overrides on pages ranking just
  outside the top results for a high-intent local query.
- Do a manual geo-grid check: search "fish shop near me" from a few real
  points within the 5 km radius (incognito, location simulated or actually
  there) and see whether the local three-pack includes this listing yet —
  the zero-cost alternative to a paid rank-tracking tool (section 6).
- Re-run Rich Results Test and PageSpeed Insights; file any regression as a
  normal bug, not a special "SEO ticket" — it's the same codebase.

**Measuring success** (per the brief): local three-pack appearances for
"fish shop near me"-style queries from within the 5 km radius, geo-grid
check results, Search Console impressions/clicks trend for the mapped
keywords in section 5, GBP profile interactions (calls, direction requests,
website clicks — all in the GBP dashboard itself), GA4 `begin_checkout`/
`purchase` conversion trend, and — the number that actually matters — real
order volume in `/admin/analytics`. None of these are guaranteed outcomes;
they're what to watch.
