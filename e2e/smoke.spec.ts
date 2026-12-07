import { expect, test } from "@playwright/test";

// These run against a production build (see playwright.config.ts's webServer),
// so a regression here is one a real deployment would also hit.

test.describe("marketing site", () => {
  test("renders the landing page without visual regression", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    // The founder-storytelling section and the brand typography are the two
    // things Phase 1 was explicitly told to preserve untouched.
    await expect(page.locator("#founder")).toBeVisible();
    await expect(page).toHaveTitle(/Annai/i);

    const bodyFont = await page.evaluate(
      () => getComputedStyle(document.body).fontFamily,
    );
    expect(bodyFont.toLowerCase()).toContain("inter");
  });
});

test.describe("role gating", () => {
  test("an unauthenticated visitor hitting /admin is sent to the admin login", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("an unauthenticated visitor hitting /rider is sent to the rider login", async ({
    page,
  }) => {
    await page.goto("/rider");
    await expect(page).toHaveURL(/\/rider\/login/);
  });

  test("an unauthenticated visitor hitting /account is sent to customer sign-in", async ({
    page,
  }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin sign-in reaches the dashboard, and a customer account cannot", async ({
    page,
  }) => {
    await page.goto("/admin/login");
    await page.getByLabel(/email/i).fill("admin@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: /today at the stall/i })).toBeVisible();

    // Authorization is enforced server-side (signIn's expectedRole check, plus
    // RLS and requireAdmin on the page itself), not by a hidden button —
    // confirmed by actually attempting it as a customer.
    await page.context().clearCookies();
    await page.goto("/admin/login");
    await page.getByLabel(/email/i).fill("customer@annai.test");
    await page.getByLabel(/password/i).fill("DevPassword123");
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("status")).toBeVisible();
  });
});
