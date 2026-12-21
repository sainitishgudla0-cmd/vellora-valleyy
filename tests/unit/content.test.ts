/** ADR 0026: what may be stored as media, product details and hero content. */
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "../../config/security-headers.mjs";
import { blobStoreHost } from "../../config/media-host.mjs";
import { DEFAULT_HERO } from "@/data/hero";
import { products } from "@/data/products";
import { heroSchema, productCreateSchema, productPatchSchema, slugify, variantCreateSchema } from "@/lib/content/schemas";
import { isAllowedMediaUrl, isForeignMediaUrl, looksLikeVideo } from "@/lib/media/rules";

const HOST = "abc123def456.public.blob.vercel-storage.com";
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("media host", () => {
  it("comes from the store id or the token, and is null for anything else", () => {
    expect(blobStoreHost({ BLOB_STORE_ID: "store_ABC123def456" })).toBe(HOST);
    expect(blobStoreHost({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_ABC123def456_fakefake" })).toBe(HOST);
    for (const env of [{}, { BLOB_STORE_ID: "evil.com/" }, { BLOB_READ_WRITE_TOKEN: "nonsense" }, { BLOB_STORE_ID: "*" }]) expect(blobStoreHost(env)).toBeNull();
  });

  it("opens the CSP for exactly that host, only when a store is connected", () => {
    const off = contentSecurityPolicy({ mediaHost: null });
    expect(off).not.toContain("vercel");
    const on = contentSecurityPolicy({ mediaHost: HOST });
    expect(on).toContain(`media-src 'self' https://${HOST};`);
    expect(on).toContain(`blob: https://${HOST};`);
    expect(on).toContain("https://vercel.com/api/blob/");
    expect(on).not.toContain("*");
    expect(on.replace(/https:\/\/vercel\.com\/api\/blob\//, "")).not.toContain("https://vercel.com");
  });
});

describe("media URLs", () => {
  it("accepts shipped files, the own store and the dev store, by kind", () => {
    for (const u of ["/images/products/kimia-dates/lifestyle.webp", `/api/media/${ID}.webp`, `https://${HOST}/media/${ID}.webp`]) expect(isAllowedMediaUrl(u, "image", HOST), u).toBe(true);
    expect(isAllowedMediaUrl(`https://${HOST}/media/${ID}.mp4`, "video", HOST)).toBe(true);
    expect(isAllowedMediaUrl(`https://${HOST}/media/${ID}.mp4`, "image", HOST)).toBe(false);
  });
  it.each(["https://evil.example/media/a.webp", `https://${HOST}.evil.example/media/${ID}.webp`, `https://${HOST}@evil.example/media/${ID}.webp`, `http://${HOST}/media/${ID}.webp`, `//${HOST}/media/${ID}.webp`, "javascript:alert(1)", "data:image/svg+xml,x", "/images/../api/x.webp", "/images/x.svg", `/api/media/${ID}.webp?x=1`, ""])("refuses %s", (u) => {
    expect(isAllowedMediaUrl(u, "image", HOST)).toBe(false);
  });
  it("flags media of a store this deployment is not connected to", () => {
    expect(isForeignMediaUrl(`https://${HOST}/media/${ID}.webp`, HOST)).toBe(false);
    expect(isForeignMediaUrl(`https://${HOST}/media/${ID}.webp`, null)).toBe(true);
    expect(isForeignMediaUrl("/images/a.webp", null)).toBe(false);
    expect(isForeignMediaUrl(undefined, null)).toBe(false);
  });
  it("recognises MP4 and WebM by content, not by the claimed type", () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(looksLikeVideo(mp4, "video/mp4")).toBe(true);
    expect(looksLikeVideo(mp4, "video/webm")).toBe(false);
    expect(looksLikeVideo(new TextEncoder().encode("<html><body>"), "video/mp4")).toBe(false);
  });
});

describe("content schemas", () => {
  const pack = { sku: "8900000000001", label: "250g", weightGrams: 250, price: 199, mrp: 249, shelfLife: "6 months", hsCode: "08041020", image: null };

  it("the built-in hero is valid, so staff can always save it back", () => expect(heroSchema.safeParse(DEFAULT_HERO).success).toBe(true));

  it("every brochure product could be saved from the editor unchanged", () => {
    for (const p of products) {
      const r = productCreateSchema.safeParse({ name: p.name, tagline: p.tagline, description: p.description, primaryCategory: p.primaryCategory, categories: p.categories, images: p.images, uses: p.uses ?? [], note: p.note ?? null, featured: !!p.featured, variants: p.variants.map((v) => ({ ...v, price: v.mrp, image: v.image ?? null })) });
      expect(r.success, `${p.slug}: ${r.success ? "" : JSON.stringify(r.error.issues)}`).toBe(true);
    }
  });

  it("hero links stay on this site", () => {
    for (const primaryHref of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "shop"]) expect(heroSchema.safeParse({ ...DEFAULT_HERO, primaryHref }).success, primaryHref).toBe(false);
    expect(heroSchema.safeParse({ ...DEFAULT_HERO, primaryHref: "/product/kimia-dates" }).success).toBe(true);
  });

  it("the hero keeps its seven packs", () => expect(heroSchema.safeParse({ ...DEFAULT_HERO, packs: DEFAULT_HERO.packs.slice(1) }).success).toBe(false));

  it("a pack never sells above its MRP and needs a real HS code", () => {
    expect(variantCreateSchema.safeParse(pack).success).toBe(true);
    expect(variantCreateSchema.safeParse({ ...pack, price: 250 }).success).toBe(false);
    expect(variantCreateSchema.safeParse({ ...pack, hsCode: "08041" }).success).toBe(false);
  });

  it("a patch cannot reach fields it does not name", () => {
    for (const extra of [{ slug: "x" }, { stockQuantity: 5 }, { adminEditedAt: null }]) expect(productPatchSchema.safeParse({ name: "Fine", ...extra }).success).toBe(false);
  });

  it("slugs are URL-safe", () => {
    expect(slugify("Nuts & Seeds — 500g!")).toBe("nuts-and-seeds-500g");
    expect(slugify("Café Dates")).toBe("cafe-dates");
    expect(slugify("ఖర్జూరం")).toBe("product");
  });
});
