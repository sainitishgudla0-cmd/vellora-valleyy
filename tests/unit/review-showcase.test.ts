import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildShowcase, displayName, statsFor, type ShowcaseProduct } from "../../src/components/home/review-data";

const products: ShowcaseProduct[] = [
  {
    slug: "kimia-dates",
    name: "Kimia Dates",
    images: { lifestyle: "/k/l.webp", front: "/k/f.webp", cutout: "/k/c.webp", gallery: ["/k/g1.webp", "/k/g2.webp"] },
    variants: [
      { label: "500g", shelfLife: "18 months" },
      { label: "250g", shelfLife: "18 months" },
      { label: "500g", shelfLife: "18 months" },
    ],
  },
  {
    slug: "premium-cashews",
    name: "Premium Cashews",
    images: { lifestyle: "/c/l.webp" },
  },
];

describe("displayName (privacy)", () => {
  it("shows first name and surname initial only", () => {
    expect(displayName("Priya Sharma")).toBe("Priya S.");
    expect(displayName("  ravi   kumar reddy ")).toBe("ravi R.");
    expect(displayName("Anil")).toBe("Anil");
  });
  it("never shows an email address or phone number", () => {
    expect(displayName("Priya priya@example.com")).toBe("Priya");
    expect(displayName("Ravi +91 98765 43210")).toBe("Ravi");
    expect(displayName("someone@example.com")).toBe("Velora Valley customer");
    expect(displayName("9876543210")).toBe("Velora Valley customer");
  });
});

describe("buildShowcase", () => {
  it("uses real reviews when there are any, and never mixes in placeholders", () => {
    const s = buildShowcase(
      [
        {
          quote: " Lovely dates ",
          name: "Priya Sharma",
          context: "Hyderabad",
          rating: 5,
          product: "kimia-dates",
          verified: true,
        },
      ],
      products,
      { placeholders: true },
    );
    expect(s.mode).toBe("reviews");
    expect(s.reviews).toHaveLength(1);
    expect(s.reviews[0]).toMatchObject({
      kind: "review",
      quote: "Lovely dates",
      name: "Priya S.",
      location: "Hyderabad",
      rating: 5,
      verified: true,
      spotlight: "/k/l.webp",
    });
    expect(s.reviews[0].product?.href).toBe("/product/kimia-dates");
  });

  it("does not invent ratings or verification", () => {
    const [r] = buildShowcase([{ quote: "Good", name: "A B", rating: 9 }], products, { placeholders: false }).reviews;
    expect(r.rating).toBeUndefined();
    expect(r.verified).toBe(false);
  });

  it("with no reviews: labelled placeholders only when allowed (development), otherwise empty", () => {
    const dev = buildShowcase([], products, { placeholders: true });
    expect(dev.mode).toBe("placeholder");
    expect(dev.reviews.every((r) => r.kind === "placeholder" && r.rating === undefined && !r.verified && /placeholder/i.test(r.quote))).toBe(true);
    expect(buildShowcase([], products, { placeholders: false })).toMatchObject({
      mode: "empty",
      reviews: [],
    });
  });

  it("the home page allows placeholders only in development builds", () => {
    const page = fs.readFileSync(path.join(__dirname, "../../src/app/page.tsx"), "utf8");
    expect(page).toContain('placeholders: process.env.NODE_ENV === "development"');
  });
});

describe("review showcase figures and supporting visuals (real data only)", () => {
  it("figures count published reviews and the customers' own ratings, never placeholders", () => {
    const s = buildShowcase(
      [
        { quote: "A", name: "A B", rating: 5 },
        { quote: "B", name: "C D", rating: 4 },
        { quote: "C", name: "E F" },
      ],
      products,
      { placeholders: true },
    );
    expect(s.stats).toEqual({ published: 3, rated: 2, average: 4.5 });
    expect(buildShowcase([], products, { placeholders: true }).stats).toEqual({ published: 0, rated: 0, average: undefined });
    expect(statsFor([])).toEqual({ published: 0, rated: 0, average: undefined });
  });

  it("product card facts come from the catalogue (pack sizes de-duplicated, packshot, shelf life)", () => {
    const [r] = buildShowcase([{ quote: "A", name: "A B", product: "kimia-dates" }], products, { placeholders: false }).reviews;
    expect(r.product).toMatchObject({ packs: ["500g", "250g"], packshot: "/k/c.webp", shelfLife: "18 months" });
  });

  it("a milestone appears only when the customer gave one", () => {
    const [a, b] = buildShowcase(
      [
        { quote: "A", name: "A B", milestone: " Third order " },
        { quote: "B", name: "C D" },
      ],
      products,
      { placeholders: false },
    ).reviews;
    expect(a.milestone).toBe("Third order");
    expect(b.milestone).toBeUndefined();
  });

  it("background photographs are product and studio shots, never marketing creatives with printed claims", () => {
    const { masonry } = buildShowcase([], products, { placeholders: true });
    expect(masonry).toEqual(["/k/l.webp", "/k/f.webp", "/c/l.webp"]);
    expect(masonry.some((m) => m.includes("/g"))).toBe(false);
  });
});
