# Visual asset manifest — final

Every visual asset the storefront, admin and rider apps use, with exact
filenames, dimensions/aspect ratios, where each is wired in, and — for what's
still a placeholder — an **image-generation prompt** so a text-to-image tool
(or a photographer briefed from the prompt) can produce a drop-in
replacement with no further direction needed.

## Status at a glance

| Asset group | Status |
|---|---|
| Cutting-option photography (6 images) | **Final, integrated** — `public/assets/cutting-options/` |
| Customer illustrations (6 images) | **Final, integrated** — `public/assets/illustrations/` |
| Decorative textures (4 images) | **Final, integrated** — `public/assets/textures/` |
| Trust badges | **Final, implemented** — Lucide icons, no image asset needed |
| Category photography (4 images), brand logo, founder photo, hero illustration | **Final** — real, pre-existing, unchanged |
| Per-product photography (7 products) | **Live placeholder** — every product falls back to its category photo |
| Combo product photography (1 product) | **Live placeholder** — falls back to the Combos category (no photo yet) |
| Banner carousel (2 slides) | **Live placeholder** — generic stock photography, not campaign creative |

---

## Integrated this pass

### Cutting-option photography

Six real photographs, one per `cutting_options.code`, now render as a small
circular thumbnail on every cutting-preference pill in the product
customization panel (`AddToCartPanel.tsx`, via `cuttingOptionImage()` in
`src/lib/format.ts`). Static mapping, not admin-configurable — the set of
cutting styles is fixed by migration, the same way it always has been; only
the pill's picture changed.

| Code | File | Shown as |
|---|---|---|
| `whole_uncleaned` | `public/assets/cutting-options/whole.webp` | "Whole, uncleaned" pill |
| `whole_cleaned` | `public/assets/cutting-options/whole-cleaned.webp` | "Whole, cleaned" pill |
| `curry_cut` | `public/assets/cutting-options/curry-cut.webp` | "Curry cut" pill |
| `steaks` | `public/assets/cutting-options/steak-cut.webp` | "Steaks" pill |
| `fillet` | `public/assets/cutting-options/boneless-fillet.webp` | "Fillet" pill |
| `deveined` | `public/assets/cutting-options/peeled-deveined.webp` | "Peeled & deveined" pill |

### Customer illustrations

Six illustrations, each matched to the UI state it best represents:

| File | UI state | Where |
|---|---|---|
| `empty-cart.webp` | Empty cart | `CartDrawer.tsx` |
| `no-orders.webp` | No order history yet | `/account/orders` empty state |
| `no-results.webp` | Search/filter returns nothing | `/shop` empty state |
| `order-success.webp` | Order just placed | `/account/orders/[orderNumber]?placed=1` |
| `out-for-delivery.webp` | Order status is `dispatched` | `/account/orders/[orderNumber]` |
| `select-location.webp` | No saved delivery address yet | `CheckoutFlow.tsx`, address step |

`EmptyState` (`src/components/ui/surfaces.tsx`) gained an optional
`illustration` prop for this; every admin-facing `EmptyState` (inventory,
orders, settings, etc.) is left exactly as it was — these six images are
customer-facing only, not retrofitted everywhere `EmptyState` appears.

### Decorative textures

Used sparingly, each in exactly one well-chosen place rather than
everywhere, per the "without cluttering" instruction:

| File | Used as |
|---|---|
| `seafood-pattern.webp` | The site's **primary background texture** (`body` in `globals.css`) — tiled, washed with a near-opaque ivory layer (93% opacity) so text stays fully legible everywhere; also a fainter (5% opacity) watermark inside every `EmptyState` |
| `coastal-texture.webp` | Background of the shared auth shell (`AuthShell.tsx`) — login/signup/forgot-password |
| `ocean-wave.webp` | Backdrop of the `/shop` page's title + search bar panel, washed with a 70%-opacity ivory layer |
| `ivory-texture.webp` | Available for reuse (e.g. a future printable packing-label background); not currently wired into a second spot, to avoid stacking two body-level textures |

### Trust badges

Implemented as `TrustBadges.tsx` using **Lucide icons only** (`Banknote`,
`Clock3`, `Scissors`, `Fish`) — no generated image asset, per this pass's
explicit instruction. Four real, operational claims, not marketing copy:
Cash on Delivery, slot-based delivery, cleaned to order, sourced same-day.
Shown on `/shop` (above the full catalogue grid) and on the product detail
page (desktop, below "Add to cart").

---

## Still placeholder — needs real photography

### Priority 1 — Per-product photography (7 products)

**Upload destination:** `/admin/catalogue/[productId]` → Photos (existing
`ImageUploader`; converts to WebP automatically).
**Format:** JPEG or PNG in, 1:1, ≥1200×1200px, plain pale background,
natural light, no people, no text overlay.

| Product | Composition | Image-generation prompt |
|---|---|---|
| Vanjaram (Seer Fish) | Whole fish, side profile, on crushed ice or a steel tray | "Professional food photography of a whole fresh seer fish (vanjaram) on crushed ice, side profile view, glistening silver-grey skin, shot from a slight overhead angle, soft natural daylight, plain pale grey background, shallow depth of field, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |
| Sankara (Red Snapper) | Whole fish, side profile, same angle as Vanjaram | "Professional food photography of a whole fresh red snapper fish on crushed ice, side profile view, vivid red-pink scales catching soft light, shot from a slight overhead angle, plain pale grey background, shallow depth of field, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |
| Paal Sura (Milk Shark) | Cleaned fillet/steaks, not whole | "Professional food photography of boneless white shark fillet steaks arranged neatly on a steel tray, clean cut edges visible, soft overhead natural light, plain pale grey background, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |
| Tiger Prawns | Overhead, 6–8 prawns fanned out | "Professional overhead food photography of 6 to 8 large tiger prawns with shells on, fanned out in a circular arrangement on a white plate, warm golden-orange banding visible, glossy wet texture suggesting freshness, soft natural light, plain pale background, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |
| Nattu Eral (Small Prawns) | Overhead, small prawns heaped in a bowl, scale cue | "Professional overhead food photography of a heap of small fresh local prawns in a white ceramic bowl, a single coin placed beside the bowl for scale, soft natural light, plain pale background, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |
| Mud Crab | 3/4 angle, claws visible, dark tray | "Professional food photography of a live mud crab with large claws, three-quarter angle view, placed on a dark slate tray for contrast, soft directional light highlighting the shell texture, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |
| Kanava (Squid) | Cleaned tubes, a few rings cut | "Professional food photography of cleaned squid tubes with a few cut into rings, arranged on a white tray, translucent pale flesh visible, soft natural light, plain pale background, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |

### Priority 2 — Combo photography (1 product, seeded)

A "Weekend Seafood Combo" (tiger prawns + mud crab + vanjaram steaks) is
seeded as a working, orderable combo product, but has no photo yet.

**Upload destination:** `/admin/catalogue/[productId]` → Photos, on the
"Weekend Seafood Combo" product. **Format:** JPEG or PNG, 1:1, ≥1200×1200px.

| Composition | Image-generation prompt |
|---|---|
| Overhead flat-lay of all three components together, styled as one purchase | "Professional overhead flat-lay food photography of a seafood combo: raw tiger prawns, a whole mud crab, and fresh fish steaks, arranged together on a large dark slate tray with crushed ice, styled as one premium bundle, soft natural light, no people, no text, square 1:1 composition, hyper-realistic, commercial seafood catalogue style" |

Also needs a category image for the "Combos" tile, same as the four existing
category photos:

**Upload destination:** `/admin/storefront` → Category images → "Combos".
**Format:** 3:4 portrait (matches the other category tiles' crop).

| Image-generation prompt |
|---|
| "Professional food photography, portrait 3:4 composition, an artfully arranged seafood combo of prawns, crab and fish on crushed ice, styled as a bundle/gift-box feel, warm inviting light, plain muted background, no people, no text, hyper-realistic, commercial catalogue style, consistent framing distance with a fish/prawns/crab product shot" |

### Priority 3 — Banner carousel (campaign creative)

Campaign scheduling (`start_at`/`end_at`) and desktop/mobile image pairs are
already fully wired in `/admin/storefront` → Banners — only the artwork
itself needs replacing.

**Upload destination:** `/admin/storefront` → Banners.
**Format:** Desktop 1920×720 (2.67:1), Mobile 750×1000 (0.75:1 portrait).

| Slide | Purpose | Image-generation prompt |
|---|---|---|
| Hero promo #1 | Lead banner — standout product or seasonal message | "Wide banner photograph, 2.67:1 landscape composition, fresh seafood (whole fish, prawns, crab) artfully arranged on ice with the left third of the frame left clean and uncluttered for text overlay, warm golden hour light, teal and gold color accents, high color saturation, no text, no logos, commercial seafood brand banner style" |
| Hero promo #2 | COD / delivery-slot reassurance, or category spotlight | "Wide banner photograph, 2.67:1 landscape composition, a delivery person's hand handing over a fresh seafood package at a doorstep, warm and trustworthy mood, left third of frame clean for text overlay, teal and gold color accents, no text, no logos, no visible faces, commercial delivery brand banner style" |

Composition rule for both: text sits on the left third against the
carousel's built-in gradient overlay — leave that area visually calm.

### Priority 4 — Category tile refresh (lowest priority, optional)

The four existing category photos are real and already look good. If
revisited purely for consistency: same aspect (3:4 portrait) and similar
camera distance so the grid reads as one shoot. No prompt needed.

## Not needed

- Collection hero images — rails show member products' own photos.
- A second banner-image bucket or upload flow — already exists.
- Lifestyle/"served dish" photography — out of scope until per-product
  photography above is closed.
- A generated trust-badge image asset — implemented with Lucide icons
  instead, per this pass's instruction.
- Loyalty-program or gamification badges — explicitly out of scope.
