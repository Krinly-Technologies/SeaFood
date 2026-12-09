# Annai Fish World — How the App Works

A plain-English walkthrough of every feature, written for the store owner and
staff — not developers. For architecture/technical decisions, see
`CLAUDE.md`; for build phases and what shipped when, see `PLAN.md`.

The app has **three separate logins**, each with its own area:

| Who | Signs in at | Can do |
|---|---|---|
| Customer | `/login` | Browse, order, track, cancel, reorder |
| Admin (you/staff) | `/admin/login` | Everything: catalogue, stock, delivery, orders, dispatch, settlement, analytics |
| Delivery rider | `/rider/login` | See today's deliveries, confirm/fail them, set their own availability |

Riders and admins can't sign themselves up — their accounts are created by
an admin ahead of time. Customers can sign up freely, with email/password or
Google.

---

## 1. Admin — Adding a new product to the catalogue

Go to **Admin → Catalogue**.

1. **Make sure a category exists first** (Categories tab → "Add a category":
   English/Tamil name, URL slug, optional photo). A product can't be created
   without one.
2. **Products tab → "Add a product"**. Fill in:
   - Name in English (required) and Tamil (optional)
   - Category
   - URL slug (used in the shop link, e.g. `/shop/vanjaram-seer-fish`)
   - Whole weight and the cleaned-weight range (so customers see honest
     before/after-cleaning weight, not a guess)
   - Low-stock warning threshold, description, SEO title/description, sort
     order, Active and "is this a combo" checkboxes
3. Saving takes you to that product's own detail page, where everything else
   gets attached:
   - **Weight packs** ("Add a pack"): label (e.g. "500 g"), pack weight,
     price, optional cleaning charge, estimated cleaned weight. A product
     needs **at least one pack** before it can be sold. Important: a 500 g
     pack and a 1 kg pack of the same fish draw from **one shared stock
     pool** — there's no separate inventory per pack size.
   - **Cutting options** (for non-combo products): attach cuts from the
     shop-wide list (managed under Catalogue → "Cutting options") with an
     extra charge and one marked as default. Only cuts you explicitly attach
     here are orderable for that fish — a customer can never order a cut you
     didn't allow.
   - **Combo components** (only if "is combo" was checked): build a combo by
     adding other existing products with a gram amount each (e.g. "Weekend
     Seafood Combo" = prawns + crab + fish, so many grams each). Each
     component still draws from its own real stock, just like selling it on
     its own.
   - **Photos**: upload, mark one as the main photo, delete as needed.
4. **A new product is invisible to customers until you publish it** — see
   the Inventory section below. You can't publish something with zero stock.

---

## 2. Admin — Receiving stock and daily publishing

Go to **Admin → Inventory**.

- **Receive tab** — "Record a receipt" every time fish/seafood comes in:
  product, quantity (kg/grams), source/supplier, cost per kg, date. Each
  receipt becomes its own tracked batch. Batches are drawn down **oldest
  first automatically (FIFO)** — you never have to think about which batch
  is being sold from; the system always sells the earliest stock first.
- **Sales & wastage tab**:
  - *Counter sale* — records a walk-in/offline sale. This reduces the same
    shared pool that online orders draw from, so a fish sold over the
    counter correctly disappears from what's available online too.
  - *Wastage* — writes off spoiled/unsellable stock.
  - *Stock correction* — fixes a manual counting mistake.
- **Today's stock tab** — the daily ritual: for every product you see
  available/held/sold/wasted grams, with a **Publish / Unpublish** toggle.
  Nothing is visible on the shop until it's published here (publishing is
  blocked if available stock is zero). There's also a "publish selected" for
  doing several products at once.
- **Ledger tab** — a read-only, permanent history of every stock movement
  (receipt, reserved, released, sold online, sold at counter, wasted,
  corrected), each with a timestamp and note. Nothing in it is ever deleted.

---

## 3. Admin — Delivery zones, slots, and riders

Go to **Admin → Delivery**.

- **Zones** — "Add a zone": pick either "a radius around a point" or "a
  drawn boundary," then set it visually on an interactive map (drag a center
  + radius, or draw the boundary by hand — no manual coordinate typing).
  Each zone has its own delivery fee, minimum order amount, optional max
  orders per slot, and an active flag.
- **Slot templates** — recurring weekly delivery windows (e.g. "Morning,
  Mon–Sat, 8–10 AM, capacity 40 orders, cutoff 60 minutes before start").
  Actual bookable, dated slots are generated from these automatically as
  customers browse — you don't create each day's slot by hand. Editing a
  template later does not change slots that already exist.
- **Upcoming slots** — shows generated dated slots with how many orders are
  booked vs. capacity, open/closed state, a manual capacity override, and a
  Block/Unblock button per slot. The capacity shown is always the *real*
  usable number — the lowest of the slot's own limit, how many riders are
  actually on that day, and what the kitchen can prepare — so it can be
  lower than the template's nominal number if riders call in unavailable.
- **Riders** — add a rider (choosing from a pre-created login — see note
  above), their rider code, vehicle number, and orders-per-slot capacity.
  Marking a rider "off today" immediately lowers that day's available
  capacity.
- **Closures** — block an entire date (festival, holiday, etc.). Recurring
  weekly days off are set separately, under Settings → Opening hours.

---

## 4. Customer — Placing an order

No login needed to browse or build a cart.

1. **`/shop`** — browse by category or search by name.
2. **Product page** — pick a weight pack and a cutting option, see the
   honest cleaned-weight estimate, and "Add to cart." Related and
   "frequently bought together" products are suggested here too.
3. **Cart drawer** — adjust quantity, remove items, see subtotal and a
   free-delivery nudge ("add ₹X more for free delivery," if the store has
   that turned on). Delivery fee and any coupon are calculated at checkout,
   not shown in the cart.
4. **"Proceed to checkout"** → `/checkout`. **This is the only point a login
   is required** — you can browse and fill a cart as a guest. If not signed
   in, you're sent to sign in (or create an account) and brought straight
   back to checkout afterward.
5. Checkout is three steps, with a live order summary on the side:
   - **Address** — pick a saved address or add a new one. Every address is
     checked against the delivery zones on the server; if it falls outside
     all zones, it's marked "not deliverable" and you can't continue with
     it. The zone also decides the delivery fee.
   - **Delivery slot** — pick a real bookable slot for that zone.
   - **Review** — optional note to the store, coupon code box (validated
     live), and the final price breakdown (subtotal, delivery fee, discount,
     total).
6. **Place order** — **Cash on Delivery only; there is no card/online
   payment anywhere in the app today.** On success, the cart clears and you
   land on the order confirmation/tracking page.
7. **`/account/orders`** — order history, each with live status, tracking,
   one-click **cancel** (only while still "confirmed," before the kitchen
   starts), and one-click **reorder** at today's prices/availability.

---

## 5. Admin — Managing incoming orders

Go to **Admin → Orders**.

- A live inbox, newest first — new orders appear instantly (no refresh
  needed) with an optional sound alert. Filter by status: Confirmed,
  Preparing, Ready, Dispatched, Delivered, Cancelled; search by order
  number, customer name, or phone.
- Order lifecycle, always moving forward, never backward:
  `confirmed → preparing → ready_for_dispatch → dispatched → delivered`
  (or `cancelled`).
- Open any order to see full details, a single "advance" button labeled for
  the next step ("Start preparing," "Mark ready for dispatch," etc.), cash
  collected vs. expected (flags a shortfall), the full item list and price
  breakdown, a printable packing label link, and a complete timestamped
  event history.
- **Cancel** is available any time before dispatch (restores stock and slot
  capacity automatically). Once an order is dispatched, it can no longer be
  casually cancelled — only handled via reschedule or "return as
  undeliverable" (see Dispatch below), so a rider already en route with cash
  on hand can't just vanish from the books.
- **Marking an order "Delivered" from this screen isn't a generic button** —
  that only happens through the rider's PIN confirmation, or a separate,
  reason-required "Force confirm delivery" admin exception that's logged for
  accountability.

---

## 6. Admin — Dispatch and rider assignment

Go to **Admin → Dispatch**.

1. Pick an upcoming delivery slot that has orders in it (shown with date,
   time window, and order count).
2. Inside that slot you see:
   - **Preparation queue** — everything to pack, consolidated across all
     orders in that slot (e.g. total kg of each fish/cut needed) — so the
     kitchen packs once for the whole slot, not order by order.
   - **Riders available** — each rider's code and current load vs. capacity
     for that slot.
   - **Unassigned orders** — each one comes with a **suggested rider
     already pre-filled**. The system clusters nearby delivery addresses
     onto the same rider automatically (a simple nearest-neighbour rule — no
     paid routing service involved), so you usually just confirm the
     suggestion. You can override it and pick a different rider before
     confirming.
   - **Assigned / out for delivery** — rider, delivery order/stop number,
     total to collect, a live map "Track" link once out for delivery, and
     the same reschedule/undeliverable options if something goes wrong.
3. The visible funnel is: **Preparing** (packing) → **Packed** (ready, no
   rider yet) → **Assigned** (rider picked) → **Out for delivery**
   (dispatched) → **Delivered** (rider PIN-confirmed, or admin's audited
   override).
4. **Failed delivery handling**: "Reschedule" moves the order to the same
   day or the next day only (seafood has to stay fresh — it can't be pushed
   out further than that), with a reason required. "Return as undeliverable"
   writes the stock off as wastage rather than restoring it to sale, since
   it already physically left the store.

---

## 7. Rider — Completing a delivery (the Rider app, `/rider`)

- **Today's dashboard** lists only today's deliveries, in the exact stop
  order dispatch assigned, each showing the customer, address, time window,
  cash to collect, a tap-to-call button, and status. While a rider has an
  active delivery, their live location is shared automatically (visible on
  the admin and customer tracking maps) — this stops as soon as the app is
  backgrounded or the delivery is done; it does not track in the background.
- Opening a delivery shows: **Call** (dials the customer), **Navigate**
  (opens Google Maps directions — no paid maps subscription needed),
  the full item list, and the amount to collect.
  - If it hasn't started yet: a **"Start delivery"** button.
  - Once started: a **"Confirm delivery"** card — rider enters the 6-digit
    PIN the customer has, plus the actual cash collected (pre-filled with
    the expected amount, but editable if there's a shortfall — nothing gets
    silently rounded up).
  - A **"Can't deliver this one?"** option opens a required reason field to
    report a failed attempt, which then shows up for the admin to reschedule
    or write off.
- **Rider availability page** — a rider marks themselves unavailable (or
  sets a reduced capacity) for specific upcoming dates; this immediately
  feeds back into the slot capacity admin and customers see. A rider can't
  go unavailable on a day they already have active deliveries booked.

---

## 8. Admin — Cash settlement and analytics

- **Admin → Settlements**: since payment is Cash on Delivery, each rider
  physically holds cash they've collected until it's handed in. This page
  shows, per rider, how much cash they're currently holding and how many
  orders it covers, plus a button to create a settlement (a formal "cash
  handed over" record) and a history of past settlements. An order can only
  ever be counted into one settlement — no risk of double-counting.
- **Admin → Analytics**: revenue by day, per-product performance (quantity
  sold, revenue, real cost of goods sold using the actual FIFO batch costs,
  gross profit), wastage and its cost, and all-time summary numbers — every
  figure is computed from real orders/stock data, nothing estimated or
  AI-guessed.

---

## Things worth remembering

- **Cash on Delivery is the only payment method right now.** No card,
  UPI, or online payment gateway is wired up yet (that's future work).
- **One stock pool per product**, shared across all its weight packs and
  across online + offline sales — never tracked separately per pack size.
- **Login is required only at checkout**, never just to browse or build a
  cart.
- **Status moves forward only.** An order can't be bounced backward through
  its stages, and "Delivered" specifically can't be set casually — it needs
  either the rider's PIN or an admin's logged exception.
- **A product must be published daily (or left published) to be visible** —
  adding it to the catalogue alone does not put it on the shop.
