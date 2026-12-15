import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packCutout } from "@/components/home/packs";
import { products } from "@/data/products";
import wide from "@/components/home/harvest/art/wide.json";
import mid from "@/components/home/harvest/art/mid.json";
import tall from "@/components/home/harvest/art/tall.json";

const root = path.resolve(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const hero = read("src/components/home/harvest/HarvestHero.tsx");
const motion = read("src/components/home/harvest/HarvestMotion.tsx");
const FIVE = ["premium-black-raisins", "premium-cashews", "roasted-super-seed-mix", "dates-chocolate", "safawi-dates"];

describe("Harvest Valley hero (ADR 0036, kept but not live since ADR 0038)", () => {
  it("carries the brand's words as real text", () => {
    expect(hero).toContain("<span>Nature&rsquo;s</span> <span>Finest</span>");
    expect(hero).toContain("straight from the valley");
    expect(hero).toContain("Velora Valley");
  });

  it("needs no WebGL and no video", () => {
    expect(hero + motion).not.toMatch(/from "three|rapier|<canvas|<video|import\(/);
  });

  for (const [name, art] of Object.entries({ wide, mid, tall })) {
    it(`${name}: every hill's picture is in place, and all five real packs stand inside the frame`, () => {
      for (const l of Object.values(art.layers)) expect(fs.existsSync(path.join(root, "public/images/brand/harvest", l.file)), l.file).toBe(true);
      expect(Object.keys(art.packs).sort()).toEqual([...FIVE].sort());
      for (const [slug, p] of Object.entries(art.packs)) {
        expect(products.some((x) => x.slug === slug), slug).toBe(true);
        expect(fs.existsSync(path.join(root, "public", packCutout(slug))), slug).toBe(true);
        expect(p.cx - p.width / 2).toBeGreaterThan(0);
        expect(p.cx + p.width / 2).toBeLessThan(1);
      }
    });
  }

  it("leaves no orphaned pictures behind a re-bake", () => {
    const used = [wide, mid, tall].flatMap((a) => Object.values(a.layers).map((l) => l.file)).sort();
    expect(fs.readdirSync(path.join(root, "public/images/brand/harvest")).sort()).toEqual(used);
  });

  it("stays still under reduced motion", () => {
    expect(motion).toContain("prefersReducedMotion()");
    expect(read("src/components/home/harvest/HarvestHero.module.css")).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*animation: none/);
  });
});
