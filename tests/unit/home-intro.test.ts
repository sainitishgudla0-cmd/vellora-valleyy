import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const root = path.join(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe("homepage intro: replays on every page load, never a blocker", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("plays on every fresh page load (a refresh replays it) and once within a page load", async () => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    const intro = await import("../../src/components/home/intro");
    expect(intro.introAlreadySeen()).toBe(false);
    intro.markIntroPlayed();
    expect(intro.introAlreadySeen()).toBe(true); // a client-side return to the homepage: no replay
    vi.resetModules(); // a refresh: a new document
    const again = await import("../../src/components/home/intro");
    expect(again.introAlreadySeen()).toBe(false);
  });

  it("nothing in the browser can silently skip it: no sessionStorage, localStorage or cookies", () => {
    for (const f of ["src/components/home/intro.ts", "src/components/home/IntroCards.tsx", "src/components/home/coin-scene.ts", "src/app/layout.tsx"]) {
      expect(read(f)).not.toMatch(/sessionStorage|localStorage|document\.cookie/);
    }
    expect(read("src/app/layout.tsx")).not.toContain("intro-seen");
    expect(read("src/styles/globals.css")).not.toContain(".intro-seen");
  });

  it("the layout still bails out within 5 s if scripts have not taken the intro over", () => {
    expect(read("src/app/layout.tsx")).toMatch(/classList\.add\('intro-bail'\)\},5000\)/);
    expect(read("src/styles/globals.css")).toContain(".intro-bail [data-intro]:not([data-intro-live]) { display: none; }");
  });

  it("scroll restoration has one owner (manual, through ScrollTrigger) so a reload never jumps to a stale offset", () => {
    expect(read("src/components/home/IntroCards.tsx")).not.toMatch(/history\.scrollRestoration\s*=/);
    const smooth = read("src/components/motion/SmoothScroll.tsx");
    expect(smooth).toContain('ScrollTrigger.clearScrollMemory("manual")');
    expect(smooth).not.toMatch(/history\.scrollRestoration\s*=/);
  });

  it("no full-screen loader covers other pages after they have rendered", () => {
    expect(read("src/app/layout.tsx")).not.toMatch(/<PageLoader\b/);
  });

  it("the intro gives way to scroll intent and never re-stops Lenis after a skip", () => {
    const src = read("src/components/home/IntroCards.tsx");
    expect(src).toContain('window.addEventListener("wheel", onIntent');
    expect(src).toContain('window.addEventListener("touchmove", onIntent');
    expect(src).toMatch(/if \(started \|\| !alive \|\| finished\) return;/);
    // no ripple: no rings, and no circular opening of the ground
    expect(src).not.toMatch(/data-intro-ring|clipPath|clip-path/);
  });
});
