import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HERO_SLIDES, framingAt } from "@/components/home/video/slides";
import { nav } from "@/config/site";
import { products } from "@/data/products";

const root = path.resolve(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");

describe("video hero (ADR 0040)", () => {
  it("is the one hero on the homepage", () => {
    expect(read("src/app/page.tsx").match(/<\w*Hero \/>/g)).toEqual(["<VideoHero />"]);
  });

  it("has two films, each with its files and a real product behind its button", () => {
    expect(HERO_SLIDES.map((s) => s.key)).toEqual(["dates", "black-raisins"]);
    for (const s of HERO_SLIDES) {
      for (const f of [s.video, s.poster]) expect(fs.existsSync(path.join(root, "public", f)), f).toBe(true);
      expect(products.map((p) => `/product/${p.slug}`)).toContain(s.href);
    }
  });

  it("starts streaming at once: the film's index comes before its data", () => {
    for (const s of HERO_SLIDES) {
      const head = fs.readFileSync(path.join(root, "public", s.video)).subarray(0, 200_000);
      expect(head.indexOf("moov"), s.video).toBeGreaterThan(0);
      expect(head.indexOf("moov")).toBeLessThan(head.indexOf("mdat"));
    }
  });

  it("leaves sideways swipes to the carousel, not the browser's back gesture", () => {
    expect(read("src/components/home/video/VideoHero.module.css")).toMatch(/\.hero \{[^}]*touch-action: pan-y/);
  });

  it("frames each shot from its own cut on", () => {
    const f = [[0, 10], [2, 20], [5, 30]] as const;
    expect([0, 1.99, 2, 4.9, 60].map((t) => framingAt(f, t))).toEqual([10, 10, 20, 20, 30]);
    for (const s of HERO_SLIDES) expect([...s.framing].sort((a, b) => a[0] - b[0])).toEqual([...s.framing]);
  });
});

describe("loyalty points (ADR 0040)", () => {
  const page = read("src/app/loyalty-points/page.tsx");

  it("takes Quality's place in the navigation", () => {
    expect(nav.map((n) => n.label)).toEqual(["Home", "Shop", "Dry Fruits", "Nuts & Seeds", "Dates", "Our Story", "Loyalty Points", "Contact"]);
    expect(nav[6].href).toBe("/loyalty-points");
  });

  it("promises no amounts while there is no programme", () => {
    expect(page).toContain("Points are not being collected yet.");
    const words = page.slice(page.indexOf("const STEPS")).replace(/(className|sizes|text-\[)=?"[^"]*"/g, "").replace(/\[[^\]\n"]*\]/g, ""); // the wording, without the styling
    expect(words).not.toMatch(/\d+\s*(%|points?\b|rupees|days|months)|₹|\bRs\b/i);
  });
});
