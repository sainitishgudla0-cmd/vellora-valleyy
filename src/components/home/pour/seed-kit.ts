/**
 * The dry-fruit glass kit (ADR 0033), taken from the glass-bowl experiment (ADR 0029, bowl-scene.ts in
 * .git/checkpoints/bowl-experiment-2026-12-14) so the hero stone, the Anatomy glass and the offline physics bake all use
 * the same pieces: the glass's dimensions and lathe profile, the procedural food shapes (dates, almonds, cashews,
 * pistachios, pumpkin and sunflower seeds) with their vertex colours, the bump textures, and the collider data.
 *
 * Units: the bowl's own (1 is about 3.5 cm; the glass is about 14 cm across). Geometry needs no DOM, so the bake script
 * (scripts/bake-glass-pour.ts) runs it under Node; `foodMaterials` draws canvas textures and is browser-only.
 */
import * as THREE from "three";

// ---- the glass ----
export const RIN = 2.15; // inner wall: a sphere of this radius
export const WALL = 0.09; // glass thickness
export const BASE_Y = 0.22; // inside bottom (the solid glass foot is below)
export const CY = BASE_Y + RIN; // centre of the wall spheres
export const RIM_Y = BASE_Y + 1.35;
export const ROUT = RIN + WALL;
export const RIM_IN = Math.sqrt(RIN * RIN - (CY - RIM_Y) ** 2);
export const RIM_OUT = Math.sqrt(ROUT * ROUT - (CY - RIM_Y) ** 2);
const FOOT_Y = 0.24;
const FOOT_R = Math.sqrt(ROUT * ROUT - (CY - FOOT_Y) ** 2);
export const RIM_ANGLE = Math.acos((CY - RIM_Y) / RIN);

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** a seeded random in [0, 1): the same composition on every visit */
export function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// value noise (deterministic, cheap): food surfaces and colour variation
const hash3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return s - Math.floor(s);
};
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}

/** the bowl's profile, turned on a lathe: flat foot, outer wall, rounded rim, inner wall down to the centre */
export function bowlProfile(n: number) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(FOOT_R - 0.05, 0), new THREE.Vector2(FOOT_R - 0.012, 0.012)];
  pts.push(new THREE.Vector2(FOOT_R, 0.06));
  const a0 = Math.acos((CY - FOOT_Y) / ROUT);
  const a1 = Math.acos((CY - RIM_Y) / ROUT);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new THREE.Vector2(ROUT * Math.sin(a), CY - ROUT * Math.cos(a)));
  }
  const rc = (RIM_IN + RIM_OUT) / 2;
  const rr = (RIM_OUT - RIM_IN) / 2;
  for (let k = 1; k < 8; k++) {
    const t = (Math.PI * k) / 8;
    pts.push(new THREE.Vector2(rc + rr * Math.cos(t), RIM_Y + rr * Math.sin(t)));
  }
  for (let i = 0; i <= n; i++) {
    const a = RIM_ANGLE * (1 - i / n);
    pts.push(new THREE.Vector2(Math.max(0, RIN * Math.sin(a)), CY - RIN * Math.cos(a)));
  }
  return pts;
}

// ---- food geometry: a sphere reshaped per vertex, with vertex colours ----
type Vtx = { x: number; y: number; z: number; c: THREE.Color };

/** SphereGeometry duplicates the seam and pole vertices: share their normals so no crease shows */
function seamFix(g: THREE.BufferGeometry, w: number, h: number) {
  const n = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  for (let iy = 0; iy <= h; iy++) {
    const a = iy * (w + 1);
    if (iy === 0 || iy === h) {
      v.set(0, 0, 0);
      for (let ix = 0; ix <= w; ix++) v.add(u.fromBufferAttribute(n, a + ix));
      v.normalize();
      for (let ix = 0; ix <= w; ix++) n.setXYZ(a + ix, v.x, v.y, v.z);
      continue;
    }
    v.fromBufferAttribute(n, a).add(u.fromBufferAttribute(n, a + w)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(a + w, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
}

function food(w: number, h: number, shape: (n: THREE.Vector3) => Vtx) {
  const g = new THREE.SphereGeometry(1, w, h);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    const r = shape(n);
    pos.setXYZ(i, r.x, r.y, r.z);
    col[i * 3] = r.c.r;
    col[i * 3 + 1] = r.c.g;
    col[i * 3 + 2] = r.c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  seamFix(g, w, h);
  g.computeBoundingSphere();
  return g;
}

const col = (hex: string) => new THREE.Color(hex);
const PAL = {
  dateDark: col("#3e1709"),
  dateLight: col("#7b3816"),
  dateCalyx: col("#a7743c"),
  almondDark: col("#7a3f1f"),
  almondLight: col("#b06e3c"),
  cashew: col("#dcbd85"),
  cashewWarm: col("#b98650"),
  pistGreen: col("#7f9a3a"),
  pistLight: col("#b2b85c"),
  pistSkin: col("#6a3442"),
  pumpkin: col("#4d6a27"),
  pumpkinLight: col("#6f8b37"),
  pumpkinEdge: col("#9fae63"),
  sunPale: col("#d9ccab"),
  sunGrey: col("#9c9481"),
};

const dateShape = (k: number) => (n: THREE.Vector3): Vtx => {
  const phi = Math.atan2(n.z, n.x);
  const warp = noise3(n.x * 2.2 + k, n.y * 2.2, n.z * 2.2 + k * 1.7);
  // long irregular folds (date skin wrinkles along its length), finer creases on top
  const s = Math.sin(phi * 5 + warp * 3.4 + n.y * 1.4 + k);
  const crease = Math.pow(1 - Math.abs(s), 5);
  const fine = noise3(n.x * 9 + k, n.y * 9, n.z * 9) - 0.5;
  const end = n.y * n.y;
  const rr = (1 - 0.08 * crease * (1 - end * 0.6) + 0.025 * fine) * (1 - 0.08 * end * end);
  const tone = clamp01(0.55 + 0.9 * (noise3(n.x * 1.6 + k * 3, n.y * 2.4, n.z * 1.6) - 0.5) - 0.55 * crease);
  const c = PAL.dateDark.clone().lerp(PAL.dateLight, tone);
  if (n.y > 0.9) c.lerp(PAL.dateCalyx, smoothstep(0.9, 0.99, n.y) * 0.75);
  return { x: n.x * 0.27 * rr + 0.03 * (1 - end), y: n.y * 0.575, z: n.z * 0.27 * rr, c };
};

const almondShape = (n: THREE.Vector3): Vtx => {
  const t = (n.y + 1) / 2;
  const tap = 1 - 0.42 * Math.pow(t, 1.7);
  const flat = 1 - 0.25 * t;
  const rr = 1 + 0.02 * (noise3(n.x * 14, n.y * 14, n.z * 14) - 0.5);
  const grain = noise3(n.x * 3 + 7, n.y * 16, n.z * 3);
  const c = PAL.almondDark.clone().lerp(PAL.almondLight, clamp01(0.2 + 0.8 * grain));
  return { x: n.x * 0.21 * tap * rr, y: n.y * 0.36, z: n.z * 0.12 * tap * flat * rr, c };
};

// the cashew: a thick capsule bent into its kidney curve
const CASHEW_BEND = 0.34;
const cashewStraight = (n: THREE.Vector3) => {
  const w = 1 + 0.08 * n.y;
  return { x: n.x * 0.165 * w, y: n.y * 0.42, z: n.z * 0.15 * w };
};
const bend = (x: number, y: number) => {
  const th = y / CASHEW_BEND;
  const rho = CASHEW_BEND - x;
  return { x: CASHEW_BEND - rho * Math.cos(th), y: rho * Math.sin(th) };
};
const cashewShape = (n: THREE.Vector3): Vtx => {
  const s = cashewStraight(n);
  const b = bend(s.x, s.y);
  const tone = noise3(n.x * 4 + 3, n.y * 4, n.z * 4);
  const c = PAL.cashew.clone().lerp(PAL.cashewWarm, clamp01(0.15 + 0.5 * tone + 0.35 * Math.max(0, n.x) * (1 - n.y * n.y) + 0.3 * n.y ** 4));
  return { x: b.x, y: b.y, z: s.z, c };
};

const pistachioShape = (n: THREE.Vector3): Vtx => {
  const t = (n.y + 1) / 2;
  const tap = 1 - 0.22 * t * t;
  const skin = smoothstep(0.58, 0.7, noise3(n.x * 4 + 5, n.y * 5.5, n.z * 4));
  const c = PAL.pistGreen.clone().lerp(PAL.pistLight, noise3(n.x * 5, n.y * 5 + 2, n.z * 5)).lerp(PAL.pistSkin, skin * 0.55);
  return { x: n.x * 0.15 * tap, y: n.y * 0.27, z: n.z * 0.14 * tap, c };
};

const pumpkinShape = (n: THREE.Vector3): Vtx => {
  const t = (n.y + 1) / 2;
  const tap = 1 - 0.35 * t * t;
  const edge = 1 - Math.abs(n.z);
  const c = PAL.pumpkin.clone().lerp(PAL.pumpkinLight, noise3(n.x * 6, n.y * 6, n.z * 6)).lerp(PAL.pumpkinEdge, smoothstep(0.8, 0.99, edge) * 0.55);
  return { x: n.x * 0.12 * tap, y: n.y * 0.2, z: n.z * 0.042 * (0.75 + 0.25 * (1 - n.y * n.y)), c };
};

const sunflowerShape = (n: THREE.Vector3): Vtx => {
  const t = (n.y + 1) / 2;
  const tap = 1 - 0.6 * t * t;
  const c = PAL.sunPale.clone().lerp(PAL.sunGrey, smoothstep(0.45, 0.8, noise3(n.x * 4, n.y * 12, n.z * 4)) * 0.6);
  return { x: n.x * 0.075 * tap, y: n.y * 0.15, z: n.z * 0.048 * tap, c };
};

// ---- the pieces ----
export const KINDS = ["dateA", "dateB", "almond", "cashew", "pistachio", "pumpkin", "sunflower"] as const;
export type Kind = (typeof KINDS)[number];

/** half extents (x, y, z) of each kind at scale 1: resting height, roll radius, glass checks */
export const EXTENT: Record<Kind, [number, number, number]> = {
  dateA: [0.3, 0.575, 0.27],
  dateB: [0.3, 0.575, 0.27],
  almond: [0.21, 0.36, 0.12],
  cashew: [0.26, 0.42, 0.15],
  pistachio: [0.15, 0.27, 0.14],
  pumpkin: [0.12, 0.2, 0.042],
  sunflower: [0.075, 0.15, 0.048],
};

/**
 * The pieces that wait on the stone and fill the glass, in the order they leave the stone (the centre of the stone
 * first). The same list for every screen: the bake (and so the glass's final composition) is shared.
 */
export const POUR: readonly Kind[] = [
  "almond", "cashew", "dateA", "pistachio", "almond", "cashew", "pumpkin", "dateB",
  "almond", "pistachio", "cashew", "sunflower", "dateA", "almond", "cashew", "pistachio",
  "pumpkin", "dateB", "almond", "cashew", "pistachio", "sunflower",
];

export function foodGeometries(detail = 1) {
  const seg = (d: number) => Math.max(8, Math.round(d * detail));
  const cashew = food(seg(32), seg(20), cashewShape);
  cashew.computeBoundingBox();
  const shift = cashew.boundingBox!.getCenter(new THREE.Vector3());
  cashew.translate(-shift.x, -shift.y, 0);
  const geo: Record<Kind, THREE.BufferGeometry> = {
    dateA: food(seg(40), seg(26), dateShape(0)),
    dateB: food(seg(40), seg(26), dateShape(2.7)),
    almond: food(seg(26), seg(18), almondShape),
    cashew,
    pistachio: food(seg(22), seg(16), pistachioShape),
    pumpkin: food(seg(16), seg(12), pumpkinShape),
    sunflower: food(seg(14), seg(10), sunflowerShape),
  };
  return geo;
}

/** collider data for the bake: the almond's hull points, and the cashew's curve as a chain of balls */
export function colliderData() {
  const g = food(10, 8, almondShape);
  const almondHull = new Float32Array(g.attributes.position.array as ArrayLike<number>);
  g.dispose();
  const c = food(32, 20, cashewShape);
  c.computeBoundingBox();
  const shift = c.boundingBox!.getCenter(new THREE.Vector3());
  c.dispose();
  const cashewBalls = [-0.32, -0.12, 0.12, 0.32].map((y) => {
    const b = bend(0, y);
    return { x: b.x - shift.x, y: b.y - shift.y, r: 0.165 * (1 + 0.08 * (y / 0.42)) };
  });
  return { almondHull, cashewBalls };
}

// ---- canvas textures (browser only) ----
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  return new THREE.CanvasTexture(c);
}

/** date skin: long fine wrinkles (a bump map, wrapped around the sphere's u, running along v) */
const wrinkles = (g: CanvasRenderingContext2D, s: number) => {
  g.fillStyle = "#909090";
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 70; i++) {
    const x0 = Math.random() * s;
    const amp = rnd(2, s / 40);
    const f = rnd(2, 6);
    g.strokeStyle = `rgba(0,0,0,${rnd(0.25, 0.6)})`;
    g.lineWidth = rnd(0.8, 2.6) * (s / 512);
    g.beginPath();
    for (let y = 0; y <= s; y += 4) g.lineTo(x0 + amp * Math.sin((y / s) * Math.PI * f + i), y);
    g.stroke();
  }
  for (let i = 0; i < s * 4; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},0.12)`;
    g.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
  }
};

/** almond skin: fine grain along the length, small pits */
const grain = (g: CanvasRenderingContext2D, s: number) => {
  g.fillStyle = "#808080";
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < s / 2; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${rnd(0.08, 0.22)})`;
    g.fillRect(Math.random() * s, Math.random() * s, rnd(0.8, 1.8), rnd(s / 30, s / 8));
  }
  for (let i = 0; i < s; i++) {
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath();
    g.arc(Math.random() * s, Math.random() * s, rnd(0.6, 1.6), 0, Math.PI * 2);
    g.fill();
  }
};

/** a soft radial spot (contact shadow), alpha only */
export function spotTexture(stops: [number, number][], rgb: string, size = 256) {
  const t = canvasTex(size, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [at, a] of stops) r.addColorStop(at, `rgba(${rgb},${a})`);
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** the food's materials (one per kind; both dates share one), as in the bowl experiment */
export function foodMaterials(textureSize: number, anisotropy: number) {
  const textures: THREE.Texture[] = [];
  const tex = (t: THREE.Texture) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    textures.push(t);
    return t;
  };
  const wrinkleTex = tex(canvasTex(textureSize / 2, wrinkles));
  const grainTex = tex(canvasTex(textureSize / 4, grain));
  const dateMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.35, bumpMap: wrinkleTex, bumpScale: 2.2 });
  const mat: Record<Kind, THREE.Material> = {
    dateA: dateMat,
    dateB: dateMat,
    almond: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, bumpMap: grainTex, bumpScale: 1.4 }),
    cashew: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, sheen: 0.15, sheenColor: new THREE.Color("#f6e3bd"), sheenRoughness: 0.7 }),
    pistachio: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    pumpkin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
    sunflower: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }),
  };
  return {
    mat,
    dispose() {
      for (const m of new Set(Object.values(mat))) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

/** the per-piece shade (lighter or darker, a touch warmer), seeded: the same piece looks the same on the stone and in the glass */
export function pieceShade(i: number, out: THREE.Color) {
  const r = seeded(9001 + i * 7919);
  r();
  return out.setRGB(1, 1, 1).multiplyScalar(0.82 + r() * 0.3).lerp(new THREE.Color(1, 0.94, 0.86), r() * 0.25);
}

// ---- the baked pour (public/models/pour/pour.bin, written by scripts/bake-glass-pour.ts) ----
export const BAKE_URL = "/models/pour/pour.bin";
export const BAKE_MAGIC = 0x56565031; // "VVP1"
/** positions are stored as int16 over +-POS_RANGE bowl units; quaternions over +-1 */
export const POS_RANGE = 8;

export type Bake = {
  fps: number;
  frames: number;
  /** per piece: its scale in the glass, the time (s) it is dropped, its drop velocity (bowl units per second) */
  pieces: { kind: Kind; s: number; t: number; v: [number, number, number] }[];
  /** frames x pieces x 7 (x, y, z, qx, qy, qz, qw) */
  data: Float32Array;
  /** seconds from the first drop to the settled glass */
  duration: number;
};

/**
 * Layout: uint32 magic, uint32 pieces, uint32 frames, float32 fps; then per piece uint32 kind index, float32 scale, float32
 * drop time, 3 x float32 drop velocity; then int16 frames x pieces x 7.
 */
export function decodeBake(buf: ArrayBuffer): Bake {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== BAKE_MAGIC) throw new Error("pour bake: bad magic");
  const n = dv.getUint32(4, true);
  const frames = dv.getUint32(8, true);
  const fps = dv.getFloat32(12, true);
  let o = 16;
  const pieces: Bake["pieces"] = [];
  for (let i = 0; i < n; i++) {
    const kind = KINDS[dv.getUint32(o, true)];
    if (!kind) throw new Error("pour bake: bad kind");
    pieces.push({ kind, s: dv.getFloat32(o + 4, true), t: dv.getFloat32(o + 8, true), v: [dv.getFloat32(o + 12, true), dv.getFloat32(o + 16, true), dv.getFloat32(o + 20, true)] });
    o += 24;
  }
  const count = frames * n * 7;
  if (buf.byteLength < o + count * 2) throw new Error("pour bake: truncated");
  const raw = new Int16Array(buf.slice(o, o + count * 2));
  const data = new Float32Array(count);
  for (let k = 0; k < count; k++) data[k] = (raw[k] / 32767) * (k % 7 < 3 ? POS_RANGE : 1);
  return { fps, frames, pieces, data, duration: (frames - 1) / fps };
}

export function encodeBake(b: Omit<Bake, "duration">): ArrayBuffer {
  const n = b.pieces.length;
  const head = 16 + n * 24;
  const buf = new ArrayBuffer(head + b.data.length * 2);
  const dv = new DataView(buf);
  dv.setUint32(0, BAKE_MAGIC, true);
  dv.setUint32(4, n, true);
  dv.setUint32(8, b.frames, true);
  dv.setFloat32(12, b.fps, true);
  let o = 16;
  for (const p of b.pieces) {
    dv.setUint32(o, KINDS.indexOf(p.kind), true);
    dv.setFloat32(o + 4, p.s, true);
    dv.setFloat32(o + 8, p.t, true);
    dv.setFloat32(o + 12, p.v[0], true);
    dv.setFloat32(o + 16, p.v[1], true);
    dv.setFloat32(o + 20, p.v[2], true);
    o += 24;
  }
  const out = new Int16Array(buf, head);
  for (let k = 0; k < b.data.length; k++) {
    const range = k % 7 < 3 ? POS_RANGE : 1;
    out[k] = Math.round(Math.max(-1, Math.min(1, b.data[k] / range)) * 32767);
  }
  return buf;
}
