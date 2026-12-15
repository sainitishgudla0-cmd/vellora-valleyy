import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.join(__dirname, "../../src");
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));

describe("scroll input is never swallowed", () => {
  it("no element opts out of Lenis wheel handling wholesale (that dropped vertical wheel over the product row)", () => {
    const offenders = files(src).filter((f) => fs.readFileSync(f, "utf8").includes("data-lenis-prevent-wheel"));
    expect(offenders).toEqual([]);
  });
  it("sideways wheel over a horizontal track stays native; vertical wheel still goes to Lenis", () => {
    const smooth = fs.readFileSync(path.join(src, "components/motion/SmoothScroll.tsx"), "utf8");
    expect(smooth).toMatch(/virtualScroll: \(\{ event, deltaX, deltaY \}\) =>/);
    expect(smooth).toContain('Math.abs(deltaX) > Math.abs(deltaY) && (event.target as Element | null)?.closest?.("[data-scroll-x]")');
    expect(fs.readFileSync(path.join(src, "components/home/FeaturedCarousel.tsx"), "utf8")).toContain("data-scroll-x");
  });
});
