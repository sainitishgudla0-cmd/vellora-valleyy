/**
 * The optional hand-over from a 3D hero to the Anatomy glass (ADR 0033): such a hero would publish its live spill (the
 * pieces it holds, and the canvas they are drawn in) and the glass scene, mounted by the Anatomy section, would follow it.
 * No hero does since the stone hero was removed (ADR 0036): the glass fills on its own. The contract's types live here;
 * three.js stays out of the page's first bundle.
 */

/** where a piece leaves the hero, on screen */
export type SpillLip = {
  x: number;
  y: number;
  /** screen velocity at the edge, px per unit of roll progress */
  vx: number;
  vy: number;
  /** px per bowl unit of the piece's geometry (its size on screen) */
  ppu: number;
  /** its orientation relative to the camera */
  qx: number;
  qy: number;
  qz: number;
  qw: number;
};

export type HeroSpill = {
  readonly count: number;
  /** each piece's roll progress: 0 resting, 1 at the front edge (from there the glass scene carries it) */
  set(t: ArrayLike<number>): void;
  /** where piece i leaves the hero, on screen now */
  lip(i: number, out: SpillLip): boolean;
};

export type LiveSpill = { spill: HeroSpill; canvas: HTMLCanvasElement };

/**
 * Whether the hero's pieces fall into the Anatomy glass (ADR 0033). Off since 2026-12-15 (ADR 0034, kept off for The
 * Living Valley, ADR 0035, by the owner's instruction): the glass fills on its own, from its section's own scroll
 * position. The linked code is kept; turn it on only with the owner's explicit approval.
 */
export const HERO_POUR_LINKED = false;

let current: LiveSpill | null = null;
const subs = new Set<(s: LiveSpill | null) => void>();

export const heroSpill = {
  get: () => current,
  set(s: LiveSpill | null) {
    current = s;
    subs.forEach((f) => f(s));
  },
  on(f: (s: LiveSpill | null) => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
};

/** whether the glass pour can run here: WebGL, motion allowed, not on a data-saver connection */
export function glassPourWanted() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const n = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (n && (n.saveData === true || /^(slow-2g|2g)$/.test(n.effectiveType ?? ""))) return false;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
