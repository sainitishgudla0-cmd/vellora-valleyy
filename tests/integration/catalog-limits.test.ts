/** The public catalogue and cart check are limited per address, generously, and stay up when the limiter store is unreachable. */
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { bucketKey, resetMemoryStore } from "@/lib/rate-limit-store";

const ip = vi.hoisted(() => ({ value: "198.18.0.1" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip.value }) }));

import { GET as products } from "@/app/api/products/route";
import { GET as product } from "@/app/api/products/[slug]/route";
import { POST as cartValidate } from "@/app/api/cart/validate/route";

const callList = () => products(new Request("http://localhost/api/products"));
const callOne = () => product(new Request("http://localhost/api/products/none"), { params: Promise.resolve({ slug: "none" }) });
const callCart = () => cartValidate(new Request("http://localhost/api/cart/validate", { method: "POST", body: JSON.stringify({ variantIds: [] }) }));
const keys = ["198.18.0.1", "198.18.0.2"].flatMap((a) => ["catalog", "cart-validate"].map((b) => bucketKey(b, a)));
const clean = () => db.rateLimitBucket.deleteMany({ where: { key: { in: keys } } });
beforeAll(clean);
afterAll(async () => {
  await clean();
  await db.$disconnect();
});

it("answers 429 after 300 calls in the window, for that address only", async () => {
  const resetAt = new Date(Date.now() + 5 * 60_000);
  await db.rateLimitBucket.createMany({ data: ["catalog", "cart-validate"].map((b) => ({ key: bucketKey(b, "198.18.0.1"), count: 299, resetAt })) });
  expect((await callList()).status).toBe(200); // the 300th
  expect((await callList()).status).toBe(429);
  expect((await callOne()).status).toBe(429); // shares the catalogue bucket
  expect((await callCart()).status).toBe(200);
  expect((await callCart()).status).toBe(429);
  ip.value = "198.18.0.2";
  expect((await callList()).status).toBe(200);
  expect((await callCart()).status).toBe(200);
});

it("keeps working on per-instance counters when the store fails", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  resetMemoryStore();
  vi.spyOn(db, "$queryRaw").mockRejectedValue(new Error("store down"));
  expect((await callCart()).status).toBe(200);
});
