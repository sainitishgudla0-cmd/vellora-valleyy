import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildShowcase, REVIEW_FILMS, type ShowcaseProduct } from "../../src/components/home/review-data";
import { HERO_SLIDES } from "../../src/components/home/video/slides";

const root = path.join(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const products: ShowcaseProduct[] = ["a", "b", "c", "d", "e", "f"].map((s) => ({ slug: s, name: s.toUpperCase(), images: { lifestyle: `/${s}.webp` } }));
const review = (quote: string) => ({ quote, name: "Priya Sharma" });

describe("films in the review story (ADR 0041)", () => {
  it("uses the two hero films and the third one, each with its file and still", () => {
    expect(REVIEW_FILMS).toHaveLength(3);
    expect(REVIEW_FILMS.slice(0, 2).map((f) => f.video)).toEqual(HERO_SLIDES.map((s) => s.video));
    for (const f of REVIEW_FILMS) for (const file of [f.video, f.poster]) expect(fs.existsSync(path.join(root, "public", file)), file).toBe(true);
  });

  it("the third film plays in every browser (H.264, index first)", () => {
    const bytes = fs.readFileSync(path.join(root, "public", REVIEW_FILMS[2].video));
    expect(bytes.indexOf("moov")).toBeLessThan(bytes.indexOf("mdat"));
    expect(bytes.indexOf("avcC")).toBeGreaterThan(0);
  });

  it("films are never reviews: no rating, no verification, not counted in the figures", () => {
    const s = buildShowcase([{ ...review("Lovely"), rating: 5 }], products, { placeholders: true, films: REVIEW_FILMS });
    const films = s.reviews.filter((r) => r.kind === "film");
    expect(films).toHaveLength(3);
    expect(films.every((f) => f.rating === undefined && !f.verified && f.milestone === undefined)).toBe(true);
    expect(s.stats).toEqual({ published: 1, rated: 1, average: 5 });
  });

  it("keeps every real review, in order, with the films between them", () => {
    const s = buildShowcase(["1", "2", "3", "4", "5"].map(review), products, { placeholders: true, films: REVIEW_FILMS });
    expect(s.mode).toBe("reviews");
    expect(s.reviews.filter((r) => r.kind === "review").map((r) => r.quote)).toEqual(["1", "2", "3", "4", "5"]);
    expect(s.reviews.some((r) => r.kind === "placeholder")).toBe(false);
  });

  it("with no reviews: six steps in the preview, the films alone in production", () => {
    expect(buildShowcase([], products, { placeholders: true, films: REVIEW_FILMS }).reviews.map((r) => r.kind)).toEqual(["film", "placeholder", "film", "placeholder", "film", "placeholder"]);
    const live = buildShowcase([], products, { placeholders: false, films: REVIEW_FILMS });
    expect(live.mode).toBe("films");
    expect(live.reviews.map((r) => r.kind)).toEqual(["film", "film", "film"]);
    expect(read("src/app/page.tsx")).toMatch(/showcase\.mode === "films"\) && <Testimonials \/>/);
  });

  it("the film stills join the product photographs in the background columns, one per column", () => {
    const s = buildShowcase([], Array.from({ length: 12 }, (_, i) => ({ slug: `p${i}`, name: `P${i}`, images: { lifestyle: `/p${i}.webp` } })), { placeholders: false, films: REVIEW_FILMS });
    const at = REVIEW_FILMS.map((f) => s.masonry.indexOf(f.poster) % 3);
    expect([...at].sort()).toEqual([0, 1, 2]);
    expect(s.masonry).toHaveLength(15);
  });
});

describe("announcement strip and header height", () => {
  it("the strip sits above the header on every page, and only there", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout.indexOf("<AnnouncementStrip />")).toBeGreaterThan(0);
    expect(layout.indexOf("<AnnouncementStrip />")).toBeLessThan(layout.indexOf("<Header "));
    expect(read("src/app/page.tsx")).not.toMatch(/Ticker \/>\s*<ParticleStory|AnnouncementStrip|HeroTicker/);
    expect(read("src/components/layout/AnnouncementStrip.tsx")).toContain('["Dry Fruits", "Nuts", "Seeds", "Dates", "Chocolates"]');
  });

  it("the header, the hero and the sticky offsets share one height", () => {
    for (const f of ["layout/Header.tsx", "home/video/VideoHero.module.css", "home/ReviewShowcase.tsx", "product/ProductDetail.tsx", "shop/ShopClient.tsx"]) expect(read(`src/components/${f}`), f).toContain("var(--header-h)");
  });
});
