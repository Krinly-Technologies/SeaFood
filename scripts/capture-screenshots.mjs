import { chromium } from "@playwright/test";
import { mkdirSync } from "fs";

const BASE = "http://127.0.0.1:3000";
const OUT = "screenshots";
mkdirSync(OUT, { recursive: true });

const pages = [
  { path: "/", name: "landing" },
  { path: "/shop", name: "shop" },
  { path: "/shop/vanjaram-seer-fish", name: "product-detail" },
  { path: "/shop/weekend-seafood-combo", name: "combo-detail" },
];

const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = window.innerHeight;
    const total = document.documentElement.scrollHeight;
    for (let y = 0; y <= total; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 250));
    }
    // Scroll back up slowly too, in case reveal-on-scroll re-triggers on
    // direction change rather than a one-time "has entered viewport" flag.
    for (let y = total; y >= 0; y -= step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 250));
    }
  });
  await page.waitForTimeout(500);
}

const browser = await chromium.launch();
for (const [vpName, viewport] of Object.entries(viewports)) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  for (const { path, name } of pages) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 30000 });
    await scrollThrough(page);
    await page.screenshot({ path: `${OUT}/${name}-${vpName}.png`, fullPage: true });
    console.log(`captured ${name}-${vpName}.png`);
  }
  await context.close();
}

// Admin analytics page (desktop only) - needs login.
const context = await browser.newContext({ viewport: viewports.desktop });
const page = await context.newPage();
await page.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
await page.getByLabel(/email/i).fill("admin@annai.test");
await page.getByLabel(/password/i).fill("DevPassword123");
await page.getByRole("button", { name: /sign in/i }).click();
await page.waitForURL(/\/admin/, { timeout: 15000 });
await page.goto(`${BASE}/admin/analytics`, { waitUntil: "networkidle" });
await scrollThrough(page);
await page.screenshot({ path: `${OUT}/admin-analytics-desktop.png`, fullPage: true });
console.log("captured admin-analytics-desktop.png");
await context.close();

await browser.close();
console.log("done");
