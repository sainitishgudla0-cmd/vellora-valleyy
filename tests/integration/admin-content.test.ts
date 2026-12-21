/** ADR 0026: product editing, media library and homepage hero, through the real routes, sessions and database. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminRole } from "@prisma/client";
import { DEFAULT_HERO } from "@/data/hero";
import { db } from "@/lib/db";
import { getProduct, getProducts } from "@/lib/catalog";
import { getHero } from "@/lib/content/hero";
import { cleanupAdminFixtures, createLegacySession, createTestAdmin, ensureSessionSecret } from "../support/admin";
import { cleanupInventoryFixtures, createInventoryVariant } from "../support/inventory";
import { POST as createProduct } from "@/app/api/admin/products/route";
import { DELETE as deleteProduct, PATCH as patchProduct } from "@/app/api/admin/products/[id]/route";
import { POST as addPack } from "@/app/api/admin/products/[id]/variants/route";
import { DELETE as deletePack, PATCH as patchPack } from "@/app/api/admin/variants/[id]/details/route";
import { GET as listMedia, POST as upload } from "@/app/api/admin/media/route";
import { DELETE as deleteMedia } from "@/app/api/admin/media/[id]/route";
import { POST as uploadUrl } from "@/app/api/admin/media/upload-url/route";
import { POST as confirmVideo } from "@/app/api/admin/media/video/route";
import { PUT as putHero } from "@/app/api/admin/hero/route";
import { GET as serveMedia } from "@/app/api/media/[name]/route";

const PREFIX = "SMOKE TEST Content";
const tag = Date.now().toString(36);
let seq = 0;
const sku = () => `CT-${tag}-${++seq}`;
const mk = (url: string, method: string, cookie?: string, body?: unknown, origin?: string) => new Request(`http://localhost${url}`, { method, headers: { host: "localhost", ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) });
const ctx = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
const read = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, any> });
const pack = (over: Record<string, unknown> = {}) => ({ sku: sku(), label: "250g", weightGrams: 250, price: 199.5, mrp: 249, shelfLife: "6 months from packaging date", hsCode: "08041020", image: null, ...over });
const product = (over: Record<string, unknown> = {}) => ({ name: `${PREFIX} ${++seq}`, tagline: "A tagline", description: "A description long enough.", primaryCategory: "dates", categories: ["dry-fruits"], images: { lifestyle: "/images/products/kimia-dates/lifestyle.webp" }, uses: ["With milk"], note: null, featured: false, variants: [pack()], ...over });
const form = (body: BlobPart, name: string, type: string) => {
  const f = new FormData();
  f.append("file", new File([body], name, { type }));
  return f;
};
const png = async (w = 40, h = 30) => new Uint8Array(await sharp({ create: { width: w, height: h, channels: 4, background: { r: 20, g: 90, b: 40, alpha: 0.5 } } }).png().toBuffer());
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);

let owner: Awaited<ReturnType<typeof createTestAdmin>>;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vv-media-"));

beforeAll(async () => {
  owner = await createTestAdmin("owner");
});
beforeEach(() => {
  ensureSessionSecret();
  vi.stubEnv("ADMIN_PASSWORD", "test-only-shared-password"); // the shared-password session exists only while this is set
  vi.stubEnv("MEDIA_LOCAL_DIR", dir);
  vi.stubEnv("BLOB_STORE_ID", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
});
afterAll(async () => {
  await db.siteContent.deleteMany({});
  await db.mediaAsset.deleteMany({});
  await db.product.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await cleanupInventoryFixtures();
  await cleanupAdminFixtures();
  fs.rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
  await db.$disconnect();
});

const create = async (over: Record<string, unknown> = {}) => {
  const r = await read(await createProduct(mk("/api/admin/products", "POST", owner.cookie, product(over))));
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body as { id: string; slug: string };
};

describe("access", () => {
  const ROUTES: [string, (c?: string, origin?: string) => Promise<Response>][] = [
    ["POST products", (c, o) => createProduct(mk("/api/admin/products", "POST", c, {}, o))],
    ["PATCH products/[id]", (c, o) => patchProduct(mk("/api/admin/products/x", "PATCH", c, {}, o), ctx({ id: "x" }))],
    ["DELETE products/[id]", (c, o) => deleteProduct(mk("/api/admin/products/x", "DELETE", c, undefined, o), ctx({ id: "x" }))],
    ["POST products/[id]/variants", (c, o) => addPack(mk("/api/admin/products/x/variants", "POST", c, {}, o), ctx({ id: "x" }))],
    ["PATCH variants/[id]/details", (c, o) => patchPack(mk("/api/admin/variants/x/details", "PATCH", c, {}, o), ctx({ id: "x" }))],
    ["DELETE variants/[id]/details", (c, o) => deletePack(mk("/api/admin/variants/x/details", "DELETE", c, undefined, o), ctx({ id: "x" }))],
    ["POST media", (c, o) => upload(mk("/api/admin/media", "POST", c, new FormData(), o))],
    ["DELETE media/[id]", (c, o) => deleteMedia(mk("/api/admin/media/x", "DELETE", c, undefined, o), ctx({ id: "x" }))],
    ["POST media/upload-url", (c, o) => uploadUrl(mk("/api/admin/media/upload-url", "POST", c, {}, o))],
    ["POST media/video", (c, o) => confirmVideo(mk("/api/admin/media/video", "POST", c, {}, o))],
    ["PUT hero", (c, o) => putHero(mk("/api/admin/hero", "PUT", c, {}, o))],
  ];
  const cookies: Partial<Record<AdminRole | "legacy", string>> = {};
  beforeAll(async () => {
    for (const role of ["operations", "catalog", "viewer"] as const) cookies[role] = (await createTestAdmin(role)).cookie;
    cookies.owner = owner.cookie;
    cookies.legacy = (await createLegacySession()).cookie;
  });
  it.each(ROUTES)("%s is for owner and catalog accounts, from this site only", async (_n, call) => {
    expect((await call()).status).toBe(401);
    for (const who of ["operations", "viewer", "legacy"] as const) expect((await call(cookies[who])).status, who).toBe(403);
    for (const who of ["owner", "catalog"] as const) expect([401, 403], who).not.toContain((await call(cookies[who])).status);
    expect((await call(cookies.owner, "https://evil.example")).status).toBe(403);
  });
  it("GET media needs the same permission", async () => {
    expect((await listMedia(mk("/api/admin/media", "GET"))).status).toBe(401);
    expect((await listMedia(mk("/api/admin/media", "GET", cookies.viewer))).status).toBe(403);
    expect((await read(await listMedia(mk("/api/admin/media", "GET", owner.cookie)))).body.mode).toBe("local");
  });
});

describe("products", () => {
  it("adds a product that is on the shop at once, in paise, with its prices audited", async () => {
    const { id, slug } = await create();
    const p = (await getProduct(slug))!;
    expect(p.categories).toEqual(["dates", "dry-fruits"]);
    expect(p.variants[0]).toMatchObject({ price: 19950, mrp: 24900, inStock: true });
    expect((await getProducts()).some((x) => x.id === id)).toBe(true);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: "product.create", targetId: id } });
    expect(log.details).toContain("19950");
  });

  it("gives a second product of the same name its own address", async () => {
    const name = `${PREFIX} Twin`;
    const a = await create({ name });
    const b = await create({ name });
    expect(b.slug).toBe(`${a.slug}-2`);
  });

  it("refuses bad input and a barcode already in use, and then stores nothing", async () => {
    const before = await db.product.count();
    const used = pack();
    await create({ variants: [used] });
    const cases: [Record<string, unknown>, number][] = [
      [{ variants: [] }, 422],
      [{ variants: [pack({ price: 300 })] }, 422],
      [{ images: { lifestyle: "https://evil.example/a.webp" } }, 422],
      [{ primaryCategory: "nope" }, 422],
      [{ variants: [used] }, 409],
    ];
    for (const [over, status] of cases) expect((await createProduct(mk("/api/admin/products", "POST", owner.cookie, product(over)))).status, JSON.stringify(over).slice(0, 60)).toBe(status);
    expect(await db.product.count()).toBe(before + 1);
  });

  it("edits details, and keeps the main category in the list", async () => {
    const { id, slug } = await create();
    const r = await read(await patchProduct(mk(`/api/admin/products/${id}`, "PATCH", owner.cookie, { name: `${PREFIX} Renamed`, primaryCategory: "nuts", uses: [], note: "" }), ctx({ id })));
    expect(r.body).toMatchObject({ ok: true, slug });
    expect(await getProduct(slug)).toMatchObject({ name: `${PREFIX} Renamed`, primaryCategory: "nuts", categories: ["nuts", "dates", "dry-fruits"], uses: [], note: null });
    expect((await patchProduct(mk("/api/admin/products/nope", "PATCH", owner.cookie, { name: "Whatever" }), ctx({ id: "nope" }))).status).toBe(404);
  });

  it("delete takes it off the shop and restore brings it back", async () => {
    const { id, slug } = await create();
    expect((await deleteProduct(mk(`/api/admin/products/${id}`, "DELETE", owner.cookie), ctx({ id }))).status).toBe(200);
    expect(await getProduct(slug)).toBeNull();
    expect(await db.variant.count({ where: { productId: id } })).toBe(1);
    await patchProduct(mk(`/api/admin/products/${id}`, "PATCH", owner.cookie, { active: true }), ctx({ id }));
    expect(await getProduct(slug)).not.toBeNull();
  });
});

describe("pack sizes", () => {
  it("adds, edits with an audited price change, and removes", async () => {
    const { id, slug } = await create();
    const added = await read(await addPack(mk(`/api/admin/products/${id}/variants`, "POST", owner.cookie, pack({ label: "500g" })), ctx({ id })));
    expect(added.status).toBe(201);
    const v = added.body.id as string;
    // lowering price and MRP together must work whichever is lower than the old value
    const edit = await read(await patchPack(mk(`/api/admin/variants/${v}/details`, "PATCH", owner.cookie, { price: 90, mrp: 100, label: "Half kilo" }), ctx({ id: v })));
    expect(edit.body).toMatchObject({ price: 9000, mrp: 10000 });
    const audit = JSON.parse((await db.auditLog.findFirstOrThrow({ where: { action: "variant.details", targetId: v } })).details!);
    expect(audit).toMatchObject({ price: { from: 19950, to: 9000 }, mrp: { from: 24900, to: 10000 } });
    expect((await patchPack(mk(`/api/admin/variants/${v}/details`, "PATCH", owner.cookie, { price: 101 }), ctx({ id: v }))).status).toBe(422);
    expect((await getProduct(slug))!.variants.map((x) => x.label)).toEqual(["250g", "Half kilo"]);
    expect((await deletePack(mk(`/api/admin/variants/${v}/details`, "DELETE", owner.cookie), ctx({ id: v }))).status).toBe(200);
  });

  it("never removes the last pack, even when two removals race", async () => {
    const { id } = await create({ variants: [pack(), pack({ label: "500g" })] });
    const ids = (await db.variant.findMany({ where: { productId: id } })).map((v) => v.id);
    const statuses = (await Promise.all(ids.map((v) => deletePack(mk(`/api/admin/variants/${v}/details`, "DELETE", owner.cookie), ctx({ id: v }))))).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(await db.variant.count({ where: { productId: id } })).toBe(1);
  });

  it("keeps a pack that has stock history", async () => {
    const { product: p, variantId } = await createInventoryVariant({ stock: 3 });
    await db.variant.create({ data: { productId: p.id, sku: sku(), label: "1kg", weightGrams: 1000, price: 100, mrp: 100, shelfLife: "x", hsCode: "0802" } });
    const r = await read(await deletePack(mk(`/api/admin/variants/${variantId}/details`, "DELETE", owner.cookie), ctx({ id: variantId })));
    expect(r.status).toBe(409);
    expect(await db.variant.count({ where: { id: variantId } })).toBe(1);
  });
});

describe("media", () => {
  it("re-encodes a photo, strips its metadata, serves it, and deletes it only when unused", async () => {
    const jpeg = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#884400" } }).withExif({ IFD0: { Copyright: "secret-place" } }).jpeg().toBuffer();
    const r = await read(await upload(mk("/api/admin/media", "POST", owner.cookie, form(new Uint8Array(jpeg), "my <b>photo</b>.jpg", "image/jpeg"))));
    expect(r.status).toBe(201);
    expect(r.body.media).toMatchObject({ kind: "image", width: 2400, height: 1200 });
    expect(r.body.media.name).not.toContain("<");
    const url = r.body.media.url as string;
    const file = await serveMedia(new Request(`http://localhost${url}`), ctx({ name: path.basename(url) }));
    expect(file.headers.get("content-type")).toBe("image/webp");
    const meta = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
    expect(meta.exif).toBeUndefined();

    const { id } = await create({ images: { lifestyle: url } });
    const del = () => deleteMedia(mk(`/api/admin/media/${r.body.media.id}`, "DELETE", owner.cookie), ctx({ id: r.body.media.id }));
    expect((await del()).status).toBe(409);
    await patchProduct(mk(`/api/admin/products/${id}`, "PATCH", owner.cookie, { images: { lifestyle: "/images/products/kimia-dates/lifestyle.webp" } }), ctx({ id }));
    expect((await del()).status).toBe(200);
    expect((await serveMedia(new Request(`http://localhost${url}`), ctx({ name: path.basename(url) }))).status).toBe(404);
  });

  it("keeps transparency, and accepts a real video", async () => {
    const r = await read(await upload(mk("/api/admin/media", "POST", owner.cookie, form(await png(), "cutout.png", "image/png"))));
    const file = await serveMedia(new Request("http://localhost/x"), ctx({ name: path.basename(r.body.media.url) }));
    expect((await sharp(Buffer.from(await file.arrayBuffer())).metadata()).hasAlpha).toBe(true);
    const v = await read(await upload(mk("/api/admin/media", "POST", owner.cookie, form(MP4, "clip.mp4", "video/mp4"))));
    expect(v.body.media).toMatchObject({ kind: "video" });
  });

  it("refuses files that are not what they claim, and no file", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>';
    const cases: [FormData, number][] = [
      [form(svg, "a.png", "image/png"), 422],
      [form("not a photo", "a.jpg", "image/jpeg"), 422],
      [form("<html>", "a.mp4", "video/mp4"), 422],
      [new FormData(), 400],
    ];
    for (const [f, status] of cases) expect((await upload(mk("/api/admin/media", "POST", owner.cookie, f))).status).toBe(status);
  });

  it("does not serve anything outside the upload folder", async () => {
    for (const name of ["../../package.json", "..%2f.env", "x.webp", "package.json"]) expect((await serveMedia(new Request("http://localhost/x"), ctx({ name }))).status, name).toBe(404);
  });

  it("answers 503 where no store is connected, and never serves disk files there", async () => {
    const r = await read(await upload(mk("/api/admin/media", "POST", owner.cookie, form(await png(), "a.png", "image/png"))));
    vi.stubEnv("APP_ENV", "production");
    expect((await upload(mk("/api/admin/media", "POST", owner.cookie, form(await png(), "a.png", "image/png")))).status).toBe(503);
    expect((await serveMedia(new Request("http://localhost/x"), ctx({ name: path.basename(r.body.media.url) }))).status).toBe(404);
    vi.stubEnv("APP_ENV", "test");
  });

  it("the video endpoints accept only this shop's own upload paths", async () => {
    const ask = (pathname: string) => uploadUrl(mk("/api/admin/media/upload-url", "POST", owner.cookie, { type: "blob.generate-presigned-url", payload: { pathname, clientPayload: null, multipart: false } }));
    for (const p of ["../x.mp4", "other/0f8fad5b-d9cb-469f-a165-70867728950e.mp4", "media/page.html"]) expect((await ask(p)).status, p).toBe(422);
    expect((await ask("media/0f8fad5b-d9cb-469f-a165-70867728950e.mp4")).status).toBe(503); // no store in tests
    vi.stubEnv("BLOB_STORE_ID", "store_abc123def456");
    expect((await confirmVideo(mk("/api/admin/media/video", "POST", owner.cookie, { url: "https://evil.example/media/0f8fad5b-d9cb-469f-a165-70867728950e.mp4", name: "x" }))).status).toBe(422);
  });
});

describe("homepage hero", () => {
  it("is the built-in design until staff save something, and falls back to it if the stored content is unusable", async () => {
    await db.siteContent.deleteMany({});
    expect(await getHero()).toEqual(DEFAULT_HERO);
    const r = await putHero(mk("/api/admin/hero", "PUT", owner.cookie, { ...DEFAULT_HERO, headline: "Fresh this winter" }));
    expect(r.status).toBe(200);
    expect((await getHero()).headline).toBe("Fresh this winter");
    expect((await putHero(mk("/api/admin/hero", "PUT", owner.cookie, { ...DEFAULT_HERO, primaryHref: "https://evil.example" }))).status).toBe(422);
    expect(await db.auditLog.count({ where: { action: "hero.update", outcome: "success" } })).toBe(1);
    await db.siteContent.update({ where: { key: "hero" }, data: { value: '{"headline":1}' } });
    expect(await getHero()).toEqual(DEFAULT_HERO);
  });
});
