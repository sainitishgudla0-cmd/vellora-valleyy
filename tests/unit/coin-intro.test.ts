import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COIN_PRODUCTS } from "@/components/home/coin-products";
import { products } from "@/data/products";

const root = path.join(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return sourceFiles(rel);
    return /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
  });
}

describe("3D coin preloader: never a blocker, never in the main bundle", () => {
  const intro = read("src/components/home/IntroCards.tsx");
  const scene = read("src/components/home/coin-scene.ts");

  it("loads the 3D scene and physics engine on demand only", () => {
    expect(intro).toContain('import("./coin-scene")');
    // only a type import otherwise (erased at build time)
    expect(intro).toMatch(/import type \{ CoinScene \} from "\.\/coin-scene";/);
    const staticUsers = sourceFiles("src").filter((f) => /from "(three|@dimforge\/rapier3d-compat)"/.test(read(f)));
    // the 3D modules (each reached only through a dynamic import, see the coin intro above)
    expect(staticUsers).toEqual([
      "src/components/home/coin-scene.ts",
      // the glass pour (ADR 0033): glass-pour is imported dynamically by ParticleStory; seed-kit only by it
      "src/components/home/pour/glass-pour.ts",
      "src/components/home/pour/seed-kit.ts",
    ]);
  });

  it("hands the page over if the scene is slow, the GPU fails or WebGL is missing", () => {
    const load = Number(intro.match(/const LOAD_LIMIT = (\d+);/)?.[1]);
    const run = Number(intro.match(/const RUN_LIMIT = (\d+);/)?.[1]);
    expect(load).toBeGreaterThan(0);
    expect(load).toBeLessThan(5000); // inside the layout's 5 s intro-bail
    expect(run).toBeLessThanOrEqual(10000);
    expect(intro).toContain("!webglAvailable()");
    expect(intro).toContain("constrainedNetwork()");
    expect(intro).toContain('addEventListener("webglcontextlost", skip');
    expect(intro).toMatch(/\.catch\(\(err: unknown\) => \{[\s\S]{0,300}?log\.warn\("intro\.scene_unavailable"[\s\S]{0,120}?skip\(\);/);
  });

  it("the pile always settles: physics stops for good, with a hard time limit", () => {
    expect(scene).toMatch(/if \(t > BRAND_AT \+ [\d.]+\) return true;/);
    expect(scene).toContain("stepping = false;");
    expect(scene).toContain("setCanSleep(true)");
  });

  it("frees every GPU and WASM resource, with a fresh canvas per run", () => {
    expect(scene).toContain("renderer.forceContextLoss()");
    expect(scene).toContain("world.free()");
    expect(scene).toContain("renderer.setAnimationLoop(null)");
    expect(intro).toContain('document.createElement("canvas")');
    expect(intro).toContain("view.remove()");
  });

  it("uses the official brand mark assets (never a redrawn logo)", () => {
    for (const f of ["mark-forest.png", "mark-cream.png"]) {
      expect(intro).toContain(`/images/brand/${f}`);
      expect(fs.existsSync(path.join(root, "public/images/brand", f))).toBe(true);
    }
  });
});

describe("3D coin preloader: product faces", () => {
  it("prints one distinct catalogue product per regular coin (16 desktop, first 10 on mobile), from existing assets", () => {
    const scene = read("src/components/home/coin-scene.ts");
    // the coin count is unchanged: 16 + the VV coin on desktop, 10 + the VV coin on mobile
    expect(scene).toContain("const COUNT = mobile ? 10 : 16;");
    expect(COIN_PRODUCTS).toHaveLength(16);
    const slugs = COIN_PRODUCTS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(16);
    expect(new Set(COIN_PRODUCTS.map((p) => p.src)).size).toBe(16);
    const catalogue = new Set(products.map((p) => p.slug));
    for (const p of COIN_PRODUCTS) {
      expect(catalogue.has(p.slug)).toBe(true);
      expect(p.src).toContain(p.src.startsWith("/images/products/") ? `/images/products/${p.slug}/` : "/images/brand/packs/");
      expect(fs.existsSync(path.join(root, "public", p.src))).toBe(true);
    }
    // the featured products come first (they are on every device, and land on top of the pile)
    const featured = products.filter((p) => p.featured).map((p) => p.slug);
    expect(new Set(slugs.slice(0, featured.length))).toEqual(new Set(featured));
  });

  it("keeps the dark borders and the VV mark on the last coin", () => {
    const scene = read("src/components/home/coin-scene.ts");
    expect(scene).toContain("drawReeding(C.bark, C.barkDeep)");
    expect(scene).not.toMatch(/drawReeding\("#[0-9a-f]{6}"/i);
    expect(scene).toContain('drawFace("brand", TEX, opts.font, markCream)');
  });
});

describe("3D coin preloader: valley finale (ADR 0030)", () => {
  const intro = read("src/components/home/IntroCards.tsx");
  const scene = read("src/components/home/coin-scene.ts");
  const valley = read("src/components/home/valley-finale.ts");

  it("is a module of its own, reached only through the on-demand 3D chunk", () => {
    const users = sourceFiles("src").filter((f) => /from "\.\/valley-finale"/.test(read(f)));
    expect(users.sort()).toEqual(["src/components/home/IntroCards.tsx", "src/components/home/coin-scene.ts"]);
    // IntroCards only borrows its type
    expect(intro).toMatch(/import type \{ HeroPackSpot \} from "\.\/valley-finale";/);
    // three and Rapier are handed in by coin-scene, never imported here
    expect(valley).not.toMatch(/from "(three|@dimforge\/rapier3d-compat)"/);
  });

  it("keeps the original cascade exit as the switchable fallback", () => {
    expect(intro).toMatch(/const FINALE: "valley" \| "cascade" = "(valley|cascade)";/);
    expect(intro).toContain("s.beginExit()");
    expect(intro).toContain("FINALE === \"valley\" && s.hasValley");
    // a valley that cannot be built leaves the scene usable (cascade) instead of failing the intro
    expect(scene).toMatch(/catch \{[\s\S]{0,200}?valley = null;/);
  });

  it("hands over to the hero, never blocks it, and does not touch the hero's own code", () => {
    expect(intro).toMatch(/\.call\(announce, \[\], EXIT_AT \+ VALLEY_HANDOVER\)/);
    expect(intro).toMatch(/\.to\(view, \{ autoAlpha: 0, duration: VALLEY_DISSOLVE_FOR/);
    expect(valley).not.toMatch(/sessionStorage|localStorage|document\.cookie/);
    // the hero's packs are read (positions), never written
    expect(intro).not.toMatch(/\[data-pack\][^\n]*\.(style|set|classList)/);
  });
});
