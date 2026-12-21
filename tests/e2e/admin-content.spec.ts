/**
 * Content management journey (ADR 0026): the owner uploads a photo, adds a product, sees it on the shop, edits and deletes
 * it, and changes the homepage headline. Everything is undone through the API, so the shop's cached pages are refreshed
 * and the visual comparison that runs later sees the approved design.
 */
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { DEFAULT_HERO } from "../../src/data/hero";
import { adminApi, closeDb, db, hasOwner, must, OWNER, stamp } from "./support/env";
import { DESKTOP, MOBILE, newContext, overflowOf, watchErrors } from "./support/page";

test.describe.configure({ mode: "serial" });
test.skip(!hasOwner(), "needs the throwaway owner account that verify:full creates");

const id = stamp();
const NAME = `SMOKE TEST Figs ${id}`;

test.afterAll(async () => {
  const api = await adminApi();
  await must(await api.put("/api/admin/hero", { data: DEFAULT_HERO }));
  for (const p of await db().product.findMany({ where: { name: { startsWith: "SMOKE TEST Figs" } } })) await must(await api.delete(`/api/admin/products/${p.id}`));
  await api.dispose();
  await db().product.deleteMany({ where: { name: { startsWith: "SMOKE TEST Figs" } } });
  await db().mediaAsset.deleteMany({});
  await closeDb();
});

test("owner adds, edits and deletes a product with a photo, and edits the homepage hero", async ({ browser }) => {
  // its own client address, so its sign-in uses its own login-limiter bucket (see admin-portal.spec.ts)
  const ctx = await newContext(browser, { ...DESKTOP, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.78" } });
  const page = await ctx.newPage();
  const errs = watchErrors(page, "admin-content");
  await page.goto("/admin?tab=products", { waitUntil: "networkidle" });
  await page.fill("#admin-email", OWNER.email!);
  await page.fill("#admin-pw", OWNER.password!);
  await page.click('button:has-text("Sign in")');
  await page.getByTestId("add-product").click();

  await page.getByLabel("Product name").fill(NAME);
  await page.getByLabel("Tagline").fill("Soft dried figs");
  await page.getByLabel("Description").fill("Dried figs packed for the browser test.");
  const main = page.getByRole("group", { name: "Main photo" });
  await main.locator('input[type="file"]').setInputFiles({ name: "figs.png", mimeType: "image/png", buffer: await sharp({ create: { width: 600, height: 600, channels: 3, background: "#7a4b2a" } }).png().toBuffer() });
  await expect(main.locator("img")).toHaveAttribute("src", /\/api\/media\/.+\.webp$/);

  // a price above the MRP is refused next to its field
  await page.getByLabel("Pack size", { exact: true }).fill("250g");
  await page.getByLabel("Weight in grams").fill("250");
  await page.getByLabel("Selling price (₹)").fill("400");
  await page.getByLabel("MRP (₹)", { exact: true }).fill("349");
  await page.getByLabel("Barcode").fill(`E2E-${id}`);
  await page.getByLabel("HS code").fill("08042010");
  await page.getByRole("button", { name: "Add product" }).click();
  await expect(page.getByText("The selling price cannot be above the MRP")).toBeVisible();
  await page.getByLabel("Selling price (₹)").fill("299");
  await page.getByRole("button", { name: "Add product" }).click();
  await page.waitForURL(/\/admin\/products\/(?!new)[^/]+$/);

  const row = await db().product.findFirstOrThrow({ where: { name: NAME } });
  const shop = await ctx.newPage();
  await shop.goto(`/product/${row.slug}`);
  await expect(shop.getByRole("heading", { level: 1 })).toHaveText(NAME);
  await expect(shop.getByText("₹299").first()).toBeVisible();
  const photo = shop.locator('img[src*="api%2Fmedia"]').first();
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth), { message: "the uploaded photo is optimised and shown" }).toBeGreaterThan(0);

  await page.getByLabel("Tagline").fill("Softer dried figs");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByRole("form", { name: "Product" }).getByText("Saved")).toBeVisible();
  await shop.reload();
  await expect(shop.getByText("Softer dried figs")).toBeVisible();

  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete product" }).click();
  await expect(page.getByRole("button", { name: "Restore product" })).toBeVisible();
  expect((await shop.goto(`/product/${row.slug}`))?.status()).toBe(404);

  await page.goto("/admin/homepage");
  await page.getByLabel("Headline", { exact: true }).fill(`Harvest ${id}`);
  await page.getByRole("button", { name: "Save homepage" }).click();
  await expect(page.getByText("Saved. The homepage is updated.")).toBeVisible();
  await shop.goto("/");
  await expect(shop.locator("#hero-title")).toContainText("Harvest");
  errs.expectClean();

  // the editors fit a phone
  const phone = await newContext(browser, { ...MOBILE, storageState: await ctx.storageState() });
  const small = await phone.newPage();
  for (const url of [`/admin/products/${row.id}`, "/admin/homepage", "/admin/media", "/admin?tab=products"]) {
    await small.goto(url, { waitUntil: "networkidle" });
    await expect(small.locator("#admin-pw"), "still signed in").toHaveCount(0);
    expect((await overflowOf(small)).px, url).toBeLessThanOrEqual(1);
  }
  await phone.close();
  await ctx.close();
});
