import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BASE_Y, CY, POUR, RIM_Y, RIN, decodeBake, encodeBake } from "../../src/components/home/pour/seed-kit";

const root = path.resolve(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const bin = fs.readFileSync(path.join(root, "public/models/pour/pour.bin"));
const bake = decodeBake(new Uint8Array(bin).buffer);

describe("glass pour (ADR 0033)", () => {
  it("bakes exactly the pieces the stone holds, in the order they leave it", () => {
    expect(bake.pieces.map((p) => p.kind)).toEqual([...POUR]);
    for (let i = 1; i < bake.pieces.length; i++) expect(bake.pieces[i].t).toBeGreaterThan(bake.pieces[i - 1].t);
    expect(bake.fps).toBe(60);
    expect(bake.duration).toBeGreaterThan(bake.pieces.at(-1)!.t);
  });

  it("ends with every piece at rest inside the glass, and well filled", () => {
    const n = bake.pieces.length;
    const last = (bake.frames - 1) * n * 7;
    const prev = (bake.frames - 2) * n * 7;
    const ys: number[] = [];
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [0, 1, 2].map((k) => bake.data[last + i * 7 + k]);
      expect(Math.hypot(x, y - CY, z)).toBeLessThan(RIN + 0.02);
      expect(y).toBeLessThan(RIM_Y + 0.9);
      // still: the last two frames agree
      for (let k = 0; k < 7; k++) expect(Math.abs(bake.data[last + i * 7 + k] - bake.data[prev + i * 7 + k])).toBeLessThan(1e-3);
      ys.push(y);
    }
    ys.sort((a, b) => a - b);
    expect((ys[Math.floor(n * 0.9)] - BASE_Y) / (RIM_Y - BASE_Y)).toBeGreaterThan(0.7);
  });

  it("round-trips the bake format", () => {
    const again = decodeBake(encodeBake({ fps: bake.fps, frames: bake.frames, pieces: bake.pieces, data: bake.data }));
    expect(again.pieces).toEqual(bake.pieces);
    expect(Math.max(...again.data.map((v, k) => Math.abs(v - bake.data[k])))).toBeLessThan(1e-6);
  });

  it("keeps three.js out of the first bundle and the particle pack as the fallback", () => {
    const story = read("src/components/home/ParticleStory.tsx");
    expect(story).toContain('import("./pour/glass-pour")');
    expect(story).toMatch(/import type \{ GlassPour \} from "\.\/pour\/glass-pour";/);
    expect(story).toContain("startGlass(startParticles)");
    expect(read("src/components/home/pour/bus.ts")).not.toMatch(/^import (?!type)[^\n]*from "three"/m);
  });

  it("fills on its own, not linked to the hero, for now (ADR 0034)", () => {
    expect(read("src/components/home/pour/bus.ts")).toMatch(/export const HERO_POUR_LINKED = false;/);
    expect(read("src/components/home/ParticleStory.tsx")).toContain("hero: HERO_POUR_LINKED ? heroSpill.get() : null");
  });
});
