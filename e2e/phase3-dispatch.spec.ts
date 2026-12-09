import { expect, test } from "@playwright/test";

// Full Phase 3 dispatch journey against a real production build + real local
// Postgres (see playwright.config.ts's webServer): an order moves from a
// fresh checkout through admin fulfilment, rider assignment, the rider PWA's
// own dashboard and delivery page, PIN-verified completion, and back to the
// admin order view as "delivered". A second, shorter test covers the
// failed-delivery path. Geolocation for the rider is granted via Playwright's
// own permission API (see the second describe block) rather than simulated
// outside the browser.
//
// Not idempotent across repeated local runs without `npm run db:reset` (rider
// capacity and COD caps accumulate) — the same caveat phase2-commerce.spec.ts
// documents for its own fixtures. CI resets the database first.

async function placeOrderAsCustomer(
  page: import("@playwright/test").Page,
  slug: string,
) {
  await page.goto(`/shop/${slug}`);
  await page.getByRole("button", { name: /add to cart/i }).click();

  await page.goto("/checkout");
  await page.getByLabel(/email/i).fill("customer@annai.test");
  await page.getByLabel(/password/i).fill("DevPassword123");
  await Promise.all([
    page.waitForURL(/\/checkout$/),
    page.getByRole("button", { name: /sign in|log in/i }).click(),
  ]);

  await page
    .getByRole("button", { name: /continue to delivery slot/i })
    .click();
  await page.locator("button", { hasText: "left" }).first().click();
  await page.getByRole("button", { name: /continue to review/i }).click();
  await page.getByRole("button", { name: /place order/i }).click();
  await expect(page).toHaveURL(/\/account\/orders\/AFW-\d+-\d+\?placed=1/);

  const orderNumber = /AFW-\d+-\d+/.exec(page.url())?.[0];
  expect(orderNumber).toBeTruthy();
  return orderNumber!;
}

async function signInAdmin(page: import("@playwright/test").Page) {
  await page.context().clearCookies();
  await page.goto("/admin/login");
  await page.getByLabel(/email/i).fill("admin@annai.test");
  await page.getByLabel(/password/i).fill("DevPassword123");
  await Promise.all([
    page.waitForURL(/\/admin$/),
    page.getByRole("button", { name: /sign in/i }).click(),
  ]);
}

async function advanceToReadyForDispatch(
  page: import("@playwright/test").Page,
  orderNumber: string,
) {
  await page.goto("/admin/orders");
  await Promise.all([
    page.waitForURL(/\/admin\/orders\/[0-9a-f-]+$/),
    page.getByRole("link", { name: orderNumber }).click(),
  ]);
  const orderId = /\/admin\/orders\/([0-9a-f-]+)$/.exec(page.url())?.[1];
  expect(orderId).toBeTruthy();

  await page.getByRole("button", { name: /start preparing/i }).click();
  await expect(page.locator("span", { hasText: /^preparing$/i })).toBeVisible();
  await page.getByRole("button", { name: /mark ready for dispatch/i }).click();
  await expect(
    page.locator("span", { hasText: /^ready for dispatch$/i }),
  ).toBeVisible();

  return orderId!;
}

async function assignRider(
  page: import("@playwright/test").Page,
  orderNumber: string,
  riderCode: string,
) {
  await page.goto("/admin/dispatch");
  const slotLinks = page.locator("a[href^='/admin/dispatch?slot=']");
  const count = await slotLinks.count();

  for (let i = 0; i < count; i += 1) {
    const href = await slotLinks.nth(i).getAttribute("href");
    await page.goto(href!);
    if ((await page.getByText(orderNumber).count()) > 0) break;
  }

  const row = page.locator("div.rounded-lg", { hasText: orderNumber }).first();
  await row
    .locator("select[name='rider_profile_id']")
    .selectOption({ label: riderCode });
  await row.getByRole("button", { name: /^assign$/i }).click();

  await expect(
    page.getByText(new RegExp(`${riderCode}.*ready for dispatch`, "i")),
  ).toBeVisible();
}

test.describe("Phase 3: full dispatch journey", () => {
  test("admin fulfils and assigns, rider delivers with a PIN, admin sees it delivered", async ({
    page,
  }) => {
    const orderNumber = await placeOrderAsCustomer(page, "sankara-red-snapper");

    await signInAdmin(page);
    const orderId = await advanceToReadyForDispatch(page, orderNumber);

    // ready_for_dispatch auto-generates a PIN now, but the admin can still
    // regenerate it (e.g. the customer lost it) — same underlying RPC.
    await page
      .getByRole("button", { name: /regenerate delivery pin/i })
      .click();
    const pinNotice = await page
      .getByRole("status")
      .filter({ hasText: /^PIN:/ })
      .textContent();
    const pin = /PIN:\s*(\d{6})/.exec(pinNotice ?? "")?.[1];
    expect(pin).toBeTruthy();

    await assignRider(page, orderNumber, "RIDER1");

    // --- Rider side ---
    await page.context().clearCookies();
    await page.goto("/rider/login");
    await page.getByLabel(/email/i).fill("rider@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await Promise.all([
      page.waitForURL(/\/rider$/),
      page.getByRole("button", { name: /sign in|log in/i }).click(),
    ]);

    await page.goto(`/rider/deliveries/${orderId}`);
    await expect(page.getByText(/ready to go/i)).toBeVisible();
    await page.getByRole("button", { name: /start delivery/i }).click();
    await expect(page.getByText(/out for delivery/i)).toBeVisible();

    await page.getByLabel(/6-digit pin/i).fill(pin!);
    await page.getByRole("button", { name: /confirm delivery/i }).click();
    // Not asserted here: the confirmation notice is transient — the same
    // server action's revalidatePath refreshes this page's own `status` prop
    // moments later, which immediately swaps DeliveryActions into its
    // "already {status}" branch. The admin-side check below is the durable,
    // non-racy assertion that the delivery actually completed.

    // --- Back to admin ---
    await signInAdmin(page);
    await page.goto(`/admin/orders/${orderId}`);
    await expect(
      page.locator("span", { hasText: /^delivered$/i }),
    ).toBeVisible();
    await expect(page.getByText(/payment:\s*paid/i)).toBeVisible();
  });

  test("a failed delivery returns the order to the unassigned dispatch queue", async ({
    page,
  }) => {
    const orderNumber = await placeOrderAsCustomer(page, "vanjaram-seer-fish");

    await signInAdmin(page);
    const orderId = await advanceToReadyForDispatch(page, orderNumber);
    await assignRider(page, orderNumber, "RIDER1");

    await page.context().clearCookies();
    await page.goto("/rider/login");
    await page.getByLabel(/email/i).fill("rider@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await Promise.all([
      page.waitForURL(/\/rider$/),
      page.getByRole("button", { name: /sign in|log in/i }).click(),
    ]);

    await page.goto(`/rider/deliveries/${orderId}`);
    await page.getByRole("button", { name: /start delivery/i }).click();
    await page.getByRole("button", { name: /can.t deliver this one/i }).click();
    await page
      .getByPlaceholder(/customer unreachable/i)
      .fill("Customer did not answer after three tries.");
    await page.getByRole("button", { name: /report failed delivery/i }).click();
    // Not asserted here: rider_report_failed_delivery clears rider_profile_id,
    // so this page's own revalidatePath refresh can 404 it (getMyDelivery's
    // ownership filter no longer matches) before the notice is observed. The
    // admin-side check below is the durable assertion that it actually reset.

    await signInAdmin(page);
    await page.goto("/admin/dispatch");
    const slotLinks = page.locator("a[href^='/admin/dispatch?slot=']");
    const count = await slotLinks.count();
    let backInQueue = false;
    for (let i = 0; i < count; i += 1) {
      const href = await slotLinks.nth(i).getAttribute("href");
      await page.goto(href!);
      const row = page.locator("div.rounded-lg", { hasText: orderNumber });
      if (
        (await row.count()) > 0 &&
        (await page
          .getByText(/everything in this slot is assigned/i)
          .count()) === 0
      ) {
        backInQueue = true;
        break;
      }
    }
    expect(backInQueue).toBe(true);
  });
});

test.describe("Phase 3: mobile viewports", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("admin orders page shows a card list, not a table, on a narrow viewport", async ({
    page,
  }) => {
    await signInAdmin(page);
    await page.goto("/admin/orders");
    await expect(page.locator(".sm\\:hidden").first()).toBeVisible();
    await page.screenshot({
      path: "test-results/phase3-admin-orders-mobile.png",
      fullPage: true,
    });
  });

  test("rider dashboard renders as an installable, bottom-tabbed app shell", async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.goto("/rider/login");
    await page.getByLabel(/email/i).fill("rider@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await Promise.all([
      page.waitForURL(/\/rider$/),
      page.getByRole("button", { name: /sign in|log in/i }).click(),
    ]);
    await expect(page.getByRole("link", { name: /today/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /availability/i }),
    ).toBeVisible();
    await page.screenshot({
      path: "test-results/phase3-rider-dashboard-mobile.png",
      fullPage: true,
    });
  });
});

test.describe("Phase 3: rider GPS sharing", () => {
  test.use({
    geolocation: { latitude: 13.0827, longitude: 80.2707 },
    permissions: ["geolocation"],
  });

  test("a rider with no active delivery shows no location-sharing indicator", async ({
    page,
  }) => {
    await page.goto("/rider/login");
    await page.getByLabel(/email/i).fill("rider@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await Promise.all([
      page.waitForURL(/\/rider$/),
      page.getByRole("button", { name: /sign in|log in/i }).click(),
    ]);
    // No "Sharing your location" indicator with nothing dispatched — see
    // LocationSharer.tsx, which only mounts its watcher once `activeOrderId`
    // is set, confirmed here against the real rendered dashboard rather than
    // the component in isolation.
    await expect(page.getByText(/sharing your location/i)).not.toBeVisible();
  });
});
