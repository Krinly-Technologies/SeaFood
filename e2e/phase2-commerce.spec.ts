import { expect, test } from "@playwright/test";

// Full Phase 2 customer journey against a real production build + real local
// Postgres (see playwright.config.ts's webServer) — browse, cart, login-gated
// checkout, a coupon, COD order placement, tracking, and self-cancellation.
// Then the same order from the admin side: it appears in the realtime inbox
// and an admin can advance its status. Uses the seeded `vanjaram-seer-fish`
// product and the seeded customer's pre-saved default address so this needs
// no fixture setup of its own.
//
// Not idempotent across repeated local runs without `npm run db:reset`:
// WELCOME10 is usage_limit_per_customer = 1, so a second run against the same
// database will see it rejected as already used. CI resets the database
// before this suite runs (see .github/workflows/ci.yml), so this is a local
// dev-loop caveat only, the same one tests/phase2-commerce.test.ts documents
// for its own synthetic fixtures.

test.describe("Phase 2: customer commerce journey", () => {
  test("browse, add to cart, checkout with a coupon, track, and cancel", async ({ page }) => {
    await page.goto("/shop");
    await expect(page.getByRole("heading", { name: /today's catch/i, level: 1 })).toBeVisible();

    await page.getByRole("link", { name: /vanjaram/i }).first().click();
    await expect(page).toHaveURL(/\/shop\/vanjaram-seer-fish/);

    // Pick the 1 kg pack so the subtotal clears both coupons' minimum order.
    await page.getByRole("button", { name: /1 kg pack/i }).click();
    await page.getByRole("button", { name: /add to cart/i }).click();

    // Login is required only here, at checkout — not to browse or add to cart.
    await page.goto("/checkout");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel(/email/i).fill("customer@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    // requireRole("customer") bounces an unauthenticated /checkout hit to plain
    // /login (no ?next=), so sign-in lands on /account by design — then we
    // navigate back to /checkout as a signed-in user would after clicking through.
    await Promise.all([
      page.waitForURL(/\/account$/),
      page.getByRole("button", { name: /sign in|log in/i }).click(),
    ]);
    await page.goto("/checkout");

    await expect(page.getByText(/dev customer/i)).toBeVisible();
    await page.getByRole("button", { name: /continue to delivery slot/i }).click();

    const firstOpenSlot = page.locator("button", { hasText: "left" }).first();
    await expect(firstOpenSlot).toBeVisible({ timeout: 10_000 });
    await firstOpenSlot.click();
    await page.getByRole("button", { name: /continue to review/i }).click();

    await page.getByPlaceholder(/coupon code/i).fill("WELCOME10");
    await page.getByRole("button", { name: /^apply$/i }).click();
    await expect(page.getByRole("status")).toContainText(/welcome10 applied/i);
    await expect(page.getByText(/coupon discount/i)).toBeVisible();

    await page.getByRole("button", { name: /place order/i }).click();

    await expect(page).toHaveURL(/\/account\/orders\/AFW-\d+-\d+\?placed=1/);
    await expect(page.getByText(/order placed/i)).toBeVisible();
    await expect(page.locator("span", { hasText: /^confirmed$/i })).toBeVisible();

    const orderNumberMatch = /AFW-\d+-\d+/.exec(page.url());
    const orderNumber = orderNumberMatch?.[0];
    expect(orderNumber).toBeTruthy();

    // It shows up in order history too, not just the just-placed detail page.
    await page.goto("/account/orders");
    await expect(page.getByText(orderNumber!)).toBeVisible();

    // Self-cancel while still "confirmed" — restores stock and slot capacity
    // server-side (tests/phase2-commerce.test.ts asserts the restoration
    // itself; this just proves the button reaches that RPC end-to-end).
    await page.goto(`/account/orders/${orderNumber}`);
    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /cancel order/i }).click();
    await expect(page.getByText(/^cancelled$/i)).toBeVisible();
  });
});

test.describe("Phase 2: admin order management", () => {
  test("a newly placed order reaches the admin inbox and can be advanced", async ({
    page,
  }) => {
    // Place a second, independent order as the customer so this test doesn't
    // depend on (or race) the cancellation test above.
    await page.goto("/shop/sankara-red-snapper");
    await page.getByRole("button", { name: /add to cart/i }).click();

    await page.goto("/checkout");
    await page.getByLabel(/email/i).fill("customer@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await Promise.all([
      page.waitForURL(/\/account$/),
      page.getByRole("button", { name: /sign in|log in/i }).click(),
    ]);
    await page.goto("/checkout");

    await page.getByRole("button", { name: /continue to delivery slot/i }).click();
    await page.locator("button", { hasText: "left" }).first().click();
    await page.getByRole("button", { name: /continue to review/i }).click();
    await page.getByRole("button", { name: /place order/i }).click();
    await expect(page).toHaveURL(/\/account\/orders\/AFW-\d+-\d+\?placed=1/);

    const orderNumber = /AFW-\d+-\d+/.exec(page.url())?.[0];
    expect(orderNumber).toBeTruthy();

    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel(/email/i).fill("admin@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await Promise.all([
      page.waitForURL(/\/admin$/),
      page.getByRole("button", { name: /sign in/i }).click(),
    ]);

    await page.goto("/admin/orders");
    // Scoped to the desktop table, not the narrow-viewport card list (Phase 3
    // added one for mobile — both render the order number in the DOM at once,
    // Tailwind's `sm:hidden`/`hidden sm:block` only toggles CSS visibility).
    const desktopTable = page.locator(".hidden.sm\\:block");
    await expect(desktopTable.getByText(orderNumber!)).toBeVisible();

    await Promise.all([
      page.waitForURL(/\/admin\/orders\/[0-9a-f-]+$/),
      desktopTable.getByRole("link", { name: orderNumber!, exact: true }).click(),
    ]);
    // Scoped to a <span> badge, not <a>, so it can't match the list page's
    // "Confirmed" filter link if navigation lands back there instead.
    await expect(page.locator("span", { hasText: /^confirmed$/i })).toBeVisible();

    await page.getByRole("button", { name: /start preparing/i }).click();
    await expect(page.locator("span", { hasText: /^preparing$/i })).toBeVisible();
  });
});
