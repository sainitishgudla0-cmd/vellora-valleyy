/**
 * The Harvest Valley: hills made of the five harvests, rendered offline (bake.mjs) into the homepage hero's stills.
 * A progressive renderer on three.js: every pass lights the scene from one direction with real shadows (the sun's disc,
 * a warm rim and the whole sky dome, importance-weighted) through a jittered lens, and hundreds of passes are averaged.
 * The result is soft area light, contact shadow, reflections and depth of field. Units are centimetres at life size, so the hills are to
 * scale with the packs that stand among them. Seeded: the same picture every time.
 */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import RAPIER from "@dimforge/rapier3d-compat";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";

const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const sn = new SimplexNoise({ random: rng(7) });
const N = (x, y, z) => sn.noise3d(x, y, z);
const fbm = (x, y, z) => N(x, y, z) * 0.6 + N(x * 2.1, y * 2.1, z * 2.1) * 0.28 + N(x * 4.3, y * 4.3, z * 4.3) * 0.12;
const ridge = (x, y, z) => 1 - Math.abs(N(x, y, z));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const C = (h) => new THREE.Color(h);
const mix = (a, b, t) => a.clone().lerp(b, clamp(t));

function shape(detail, fn) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("uv"); g.deleteAttribute("normal");
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    const r = fn(n);
    p.setXYZ(i, r[0], r[1], r[2]);
    r[3].toArray(col, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// ── the pieces: long axis y, flat axis z ──
const cashew = (k) => (n) => {
  const lat = Math.asin(clamp(n.y, -1, 1)) / (Math.PI / 2), phi = Math.atan2(n.z, n.x);
  const cr = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(lat), 2.5)), 0.5);
  const bendA = 1.42 + 0.12 * Math.sin(k * 3), R = 0.98, th = lat * bendA;
  const fat = 0.56 * (1 + 0.16 * lat) * (1 + 0.05 * fbm(n.x * 1.4 + k, n.y * 1.4, n.z * 1.4));
  const cp = Math.cos(phi), sp = Math.sin(phi);
  const seam = Math.exp(-Math.pow(sp / 0.09, 2)) * 0.045 * (0.5 + 0.5 * N(n.y * 2 + k, k, 0));
  const inner = cp < 0 ? -0.1 * Math.pow(-cp, 3) : 0;
  const lumps = 0.02 * N(n.x * 5 + k, n.y * 5, n.z * 5);
  const a = cr * fat * (1 + inner - seam + lumps);
  const rad = R + a * cp;
  const tone = 0.5 + 0.5 * fbm(n.x * 1.8 + k * 2, n.y * 1.8, n.z * 1.8);
  const c = mix(C("#f5dfb6"), C("#e0b880"), tone * 0.75 + seam * 5);
  c.lerp(C("#c2935a"), 0.32 * ss(0.8, 1, Math.abs(lat)) + 0.22 * ss(0.5, 0.9, N(n.x * 3, n.y * 3 + k, n.z * 3)));
  return [rad * Math.cos(th) - R * 0.8, rad * Math.sin(th), a * sp * 0.86, c];
};
const pumpkin = (k) => (n) => {
  const t = (n.y + 1) / 2, tap = 1 - 0.5 * Math.pow(t, 2.2), r = Math.hypot(n.x, n.y);
  const rim = ss(0.82, 0.95, r) * (1 - ss(0.985, 1, r));
  const curve = 0.05 * n.x * n.x + 0.06 * Math.sin(n.y * 1.5 + k);
  const c = mix(C("#4a5c28"), C("#75824a"), 0.5 + 0.6 * fbm(n.x * 2 + k, n.y * 1.2, n.z));
  c.lerp(C("#b3b283"), rim * 0.55).lerp(C("#6d4f22"), 0.35 * ss(0.35, 0.8, N(n.x * 2.4 + k * 4, n.y * 2.4, 3)));
  return [n.x * 0.46 * tap, n.y * 0.84, Math.sign(n.z) * Math.pow(Math.abs(n.z), 0.7) * 0.13 * (1 + 0.35 * rim) + curve, c];
};
const sunflower = (k) => (n) => {
  const t = (n.y + 1) / 2, tap = 1 - 0.62 * Math.pow(t, 1.8);
  const c = mix(C("#d9caa4"), C("#a39272"), 0.5 + 0.7 * fbm(n.x * 3 + k, n.y * 1.2, n.z * 3));
  c.lerp(C("#8a6a3c"), 0.35 * ss(0.75, 1, n.y));
  return [n.x * 0.29 * tap, n.y * 0.58, n.z * 0.17 * tap, c];
};
const raisin = (k) => (n) => {
  const w = 0.35 * N(n.x + k, n.y, n.z);
  const a = ridge(n.x * 1.25 + k * 5 + w, n.y * 0.6 + w, n.z * 1.25), b = ridge(n.x * 2.6 + w, n.y * 1.3 + k * 3, n.z * 2.6 + w), f = ridge(n.x * 5 + k, n.y * 3, n.z * 5);
  const d = 1 - 0.3 * Math.pow(a, 5) - 0.13 * Math.pow(b, 6) - 0.015 * Math.pow(f, 4);
  const c = mix(C("#34222a"), C("#5f3d38"), 0.4 + 0.6 * fbm(n.x * 1.5 + k, n.y, n.z)).lerp(C("#1d1016"), 0.55 * Math.pow(a, 4));
  c.lerp(C("#75606c"), 0.34 * ss(0.1, 0.7, N(n.x * 2.2, n.y * 2.2 + k, n.z * 2.2)) * (1 - Math.pow(a, 3)));
  return [n.x * 0.62 * d, n.y * 0.92 * d, n.z * 0.54 * d, c];
};
const date = (k) => (n) => {
  const w = 0.4 * N(n.x * 1.2 + k, n.y * 1.3, n.z * 1.2);
  const a = ridge(n.x * 1.9 + k * 4 + w, n.y * 0.55, n.z * 1.9 + w), b = ridge(n.x * 3 + w, n.y * 0.9 + k, n.z * 3), f = ridge(n.x * 7, n.y * 2 + k, n.z * 7);
  const d = 1 - 0.15 * Math.pow(a, 5) - 0.06 * Math.pow(b, 5) - 0.008 * Math.pow(f, 3) + 0.05 * fbm(n.x + k, n.y, n.z);
  const tone = 0.45 + 0.6 * fbm(n.x * 1.3 + k * 2, n.y * 1.1, n.z * 1.3);
  const c = mix(C("#3d1c0f"), C("#844a22"), tone).lerp(C("#1f0d07"), 0.55 * Math.pow(a, 6));
  const cap = ss(0.955, 0.985, n.y);
  c.lerp(C("#b98a4c"), cap * 0.85);
  const yy = Math.sign(n.y) * Math.pow(Math.abs(n.y), 0.93);
  return [n.x * 0.98 * d, yy * 1.95 * (1 - 0.03 * cap), n.z * 0.93 * d, c];
};
const choco = (k) => (n) => {
  const d = 1 + 0.075 * fbm(n.x * 0.9 + k * 3, n.y * 0.9, n.z * 0.9) + 0.012 * Math.sin(n.y * 13 + 3 * N(n.x + k, n.y, n.z)) * ss(0, 0.6, n.z);
  const c = mix(C("#35190e"), C("#4d2717"), 0.5 + 0.5 * fbm(n.x * 2 + k, n.y * 2, n.z * 2));
  const yy = Math.sign(n.y) * Math.pow(Math.abs(n.y), 0.9);
  return [n.x * 1.12 * d, yy * 1.9 * d, n.z * 1.02 * d, c];
};

const KINDS = {
  cashew: { make: cashew, r: 0.95, half: [0.75, 1.35, 0.5], mat: { roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.45 }, lift: 0.5, bounce: 0.2, body: [[0.5, 0.28, 0.2, 0], [0.48, 0.18, -0.14, 0.7, 0.95], [0.42, 0.18, -0.14, -0.7, -0.95]] },
  pumpkin: { make: pumpkin, r: 0.5, half: [0.45, 0.84, 0.14], mat: { roughness: 0.46, clearcoat: 0.2, clearcoatRoughness: 0.4 }, lift: 0.16, bounce: 0.1 },
  sunflower: { make: sunflower, r: 0.36, half: [0.28, 0.58, 0.17], mat: { roughness: 0.6 }, lift: 0.17, bounce: 0.12 },
  raisin: { make: raisin, r: 0.62, half: [0.6, 0.9, 0.5], mat: { roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35 }, lift: 0.4, bounce: 0.1, body: [[0.5, 0.36]] },
  date: { make: date, r: 1.2, half: [0.95, 1.9, 0.9], mat: { roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.24 }, lift: 0.7, bounce: 0.08, body: [[0.86, 0.98]] },
  choco: { make: choco, r: 1.28, half: [1.1, 1.9, 1], mat: { roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.16 }, lift: 0.8, bounce: 0.08, body: [[1.02, 0.84]] },
};

/** a hill: its crest follows the line drawn in the config, and it falls towards the camera from there, with furrows along it */
function surface(h) {
  const L = h.crest;
  const line = (x) => {
    let i = 1; while (i < L.length - 1 && x > L[i][0]) i++;
    // monotone-ish cubic through the drawn points
    const [x0, y0] = L[i - 1], [x1, y1] = L[i], d = x1 - x0, t = clamp((x - x0) / d);
    const m = (k) => (k <= 0 || k >= L.length - 1 ? 0 : (L[k + 1][1] - L[k - 1][1]) / (L[k + 1][0] - L[k - 1][0])) * (h.soft ?? 0.8);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * d * m(i - 1) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * d * m(i);
  };
  return (x, z) => {
    const H = line(x) + (h.rough ?? 0.6) * (0.9 * N(x * 0.07, h.z * 0.3, 1) + 0.45 * N(x * 0.16, z * 0.1, 2));
    const dz = z - h.z;
    const fall = dz > 0 ? 1 - Math.pow(dz / h.depth, 1.35) : 1 - Math.pow(-dz / (h.depth * 0.45), 2);
    let y = h.floor + (H - h.floor) * fall;
    if (h.furrow) y += h.furrow.a * Math.sin((dz + h.furrow.bow * Math.pow(x / 50, 2) * 10 + 1.2 * N(x * 0.03, 4, 1)) * ((2 * Math.PI) / h.furrow.p)) * ss(0, 3, dz);
    return y;
  };
}

/** the config is drawn in screen units (x and y of `unit`); this places it in the world */
function place(cfg, cam) {
  const [uw, uh] = cfg.unit, v = new THREE.Vector3();
  const at = (x, y, z) => { v.set((x / uw) * 2 - 1, 1 - (y / uh) * 2, 0.5).unproject(cam).sub(cam.position); return v.multiplyScalar((z - cam.position.z) / v.z).add(cam.position).clone(); };
  for (const h of cfg.hills) {
    // the drawn line is where the heap ends, so the ground lies a heap's thickness lower
    const K = KINDS[h.mix[0][0]], pile = K.body ? (h.layers ?? 3) * K.half[2] * 1.9 * h.scale : 0.5 * h.scale;
    h.crest = h.line.map(([x, y]) => { const p = at(x, y, h.z); return [p.x, p.y - pile]; });
    h.floor = Math.min(...h.crest.map((p) => p[1])) - h.drop;
    h.x = [h.crest[0][0], h.crest[h.crest.length - 1][0]];
  }
  for (const p of cfg.packs) {
    const h = cfg.hills[p.hill], z = h.z - 3, a = at(p.cx - p.width / 2, p.bottom, z), b = at(p.cx + p.width / 2, p.bottom, z);
    p.x = (a.x + b.x) / 2; p.y = a.y; p.z = z; p.w = b.x - a.x; p.h = p.w / p.aspect; p.d = p.box ? p.w * 0.45 : p.w * 0.3;
  }
}

/** lets the larger pieces fall and find their places: real contact, no piece inside another */
function settle(h, f, items) {
  const list = items.filter((it) => KINDS[it.g.kind].body);
  if (!list.length) return;
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 }); world.timestep = 1 / 120;
  const [x0, x1] = h.x, nx = 220, nz = 70, z0 = h.z - h.depth * 0.3, z1 = h.z + h.depth * 1.05, v = [], ix = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 - 3 + ((x1 - x0 + 6) * i) / nx, z = z0 + ((z1 - z0) * j) / nz; v.push(x, f(x, z) - 0.4 * h.scale + 0.25 * h.scale * N(x * 0.8, z * 0.8, 5), z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(ix)).setFriction(1.6));
  const bodies = list.map((it) => {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(it.p.x, it.p.y, it.p.z).setRotation(it.q).setLinearDamping(3).setAngularDamping(4));
    for (const [r, hh, cx, cy, rz] of KINDS[it.g.kind].body) {
      const c = hh ? RAPIER.ColliderDesc.capsule(hh * it.s, r * it.s) : RAPIER.ColliderDesc.ball(r * it.s);
      c.setTranslation((cx ?? 0) * it.s, (cy ?? 0) * it.s, 0).setFriction(1.3).setRestitution(0);
      if (rz) c.setRotation({ x: 0, y: 0, z: Math.sin(rz / 2), w: Math.cos(rz / 2) });
      world.createCollider(c, b);
    }
    return b;
  });
  // each piece is drawn into the hillside beneath it, so steep slopes hold as a packed heap would
  for (let i = 0; i < 190; i++) {
    for (const b of bodies) {
      const t = b.translation(), e = 0.8, nx2 = f(t.x - e, t.z) - f(t.x + e, t.z), nz2 = f(t.x, t.z - e) - f(t.x, t.z + e), l = (-300 * b.mass()) / Math.hypot(nx2, 2 * e, nz2);
      b.resetForces(false); b.addForce({ x: nx2 * l, y: 2 * e * l, z: nz2 * l }, true);
    }
    world.step();
  }
  list.forEach((it, i) => { it.p.copy(bodies[i].translation()); it.q.copy(bodies[i].rotation()); });
  world.free();
}

function plant(h, seed, detail, scene, layer) {
  const R = rng(seed), f = surface(h), m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const up = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3(), b = new THREE.Matrix4();
  const items = [];
  const groups = h.mix.map(([kind, share]) => ({ kind, share, geos: [0, 1, 2, 3].map((v) => shape(detail, KINDS[kind].make(v * 1.7 + 0.6))), list: [[], [], [], []] }));
  const pickKind = () => { let u = R(); for (const g of groups) { if ((u -= g.share) < 0) return g; } return groups[0]; };
  // dart throwing on a grid: an even, natural heap, in layers from the ground up
  for (let L = 0; L < (h.layers ?? 3); L++) {
    const rr = h.mix.reduce((a, [k, sh]) => a + KINDS[k].r * sh, 0) * h.scale * (L >= 2 ? 1.7 : 1.12);
    const cell = rr / Math.SQRT2, grid = new Map(), [x0, x1] = h.x, z0 = h.z - h.depth * 0.22, z1 = h.z + h.depth;
    const tries = Math.round((((x1 - x0) * (z1 - z0)) / (rr * rr)) * 7);
    for (let i = 0; i < tries; i++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0), gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      let ok = true;
      for (let a = -2; a <= 2 && ok; a++) for (let c = -2; c <= 2; c++) { const o = grid.get(gx + a + "," + (gz + c)); if (o && Math.hypot(o[0] - x, o[1] - z) < rr) { ok = false; break; } }
      if (!ok) continue;
      grid.set(gx + "," + gz, [x, z]);
      const g = pickKind(), K = KINDS[g.kind], e = 0.4;
      const y = f(x, z);
      up.set(f(x - e, z) - f(x + e, z), 2 * e, f(x, z - e) - f(x, z + e)).normalize();
      const tilt = L >= 2 ? 0.3 : 0.5;
      up.x += (R() - 0.5) * tilt * 1.6; up.z += (R() - 0.5) * tilt * 1.6; up.normalize();
      const th = R() * Math.PI * 2;
      dir.set(Math.cos(th), 0, Math.sin(th)); dir.addScaledVector(up, -dir.dot(up)).normalize();
      side.crossVectors(dir, up);
      b.makeBasis(side, dir, up); q.setFromRotationMatrix(b);
      q2.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (R() - 0.5) * (K.half[2] / K.half[0] > 0.7 ? 6.28 : 0.9)); q.multiply(q2);
      const sc = h.scale * (0.86 + R() * 0.28);
      p.set(x, y, z).addScaledVector(up, (K.lift * (L * 0.95 - 0.7) + (R() - 0.5) * 0.15) * h.scale);
      if (K.body) p.copy(new THREE.Vector3(x, y, z)).addScaledVector(up, K.lift * (0.6 + L * 1.9) * h.scale);
      items.push({ g, v: Math.floor(R() * 4), p: p.clone(), q: q.clone(), s: sc, t: 0.82 + R() * 0.34, hue: (R() - 0.5) * 0.07 });
    }
  }
  settle(h, f, items);
  for (const it of items) g_push(it);
  function g_push(it) { m.compose(it.p, it.q, s.setScalar(it.s)); it.g.list[it.v].push([m.clone(), it.t, it.hue]); }
  let count = 0;
  const col = new THREE.Color();
  for (const g of groups) {
    const K = KINDS[g.kind];
    const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, ...K.mat });
    mat.emissive = new THREE.Color(0, 0, 0);
    // light bounced between neighbouring pieces, coloured by the piece itself
    mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * ${K.bounce.toFixed(3)} * (0.55 + 0.45 * normal.y);`); };
    g.list.forEach((l, v) => {
      if (!l.length) return;
      const im = new THREE.InstancedMesh(g.geos[v], mat, l.length);
      l.forEach(([mm, t, hue], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, col.setRGB(t * (1 + hue), t, t * (1 - hue))); });
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.layers.set(layer);
      scene.add(im); count += l.length;
    });
  }
  // the ground under the heap
  const [x0, x1] = h.x, gw = 160, gd = 60, pos = [], idx = [];
  for (let j = 0; j <= gd; j++) for (let i = 0; i <= gw; i++) { const x = x0 + ((x1 - x0) * i) / gw, z = h.z - h.depth * 0.2 + (h.depth * 1.2 * j) / gd; pos.push(x, f(x, z) - 0.75 * h.scale * KINDS[h.mix[0][0]].lift * 1.2, z); }
  for (let j = 0; j < gd; j++) for (let i = 0; i < gw; i++) { const a = j * (gw + 1) + i; idx.push(a, a + gw + 1, a + 1, a + 1, a + gw + 1, a + gw + 2); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
  const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: h.ground, roughness: 1, side: THREE.DoubleSide })); gm.castShadow = gm.receiveShadow = true; gm.layers.set(layer);
  scene.add(gm);
  return { count, f };
}

export async function bake(cfg) {
  const { w, h } = cfg;
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true, powerPreference: "high-performance" });
  renderer.setSize(w, h, false); renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  await RAPIER.init();
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(cfg.fov, w / h, 5, 600);
  const eye = new THREE.Vector3(...cfg.eye), at = new THREE.Vector3(...cfg.at);
  cam.position.copy(eye); cam.lookAt(at); cam.updateMatrixWorld();
  place(cfg, cam);
  const counts = cfg.hills.map((hh, i) => plant(hh, 100 + i * 17, hh.detail, scene, i + 1).count);
  // the packs: unseen, but their shadows fall on the hills behind and beside them
  for (const pk of cfg.packs) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(pk.w * 0.88, pk.h * 0.95, pk.d), new THREE.MeshBasicMaterial());
    box.position.set(pk.x, pk.y + pk.h * 0.475, pk.z - pk.d / 2); box.castShadow = true; box.layers.set(20); scene.add(box);
  }
  const light = new THREE.DirectionalLight(0xffffff, 1); light.castShadow = true;
  const S = cfg.shadow; light.shadow.mapSize.set(4096, 4096);
  Object.assign(light.shadow.camera, { left: -S.r, right: S.r, top: S.r, bottom: -S.r, near: 1, far: 420 });
  light.shadow.bias = -0.0004; light.shadow.normalBias = 0.06; light.shadow.radius = 1;
  light.target.position.set(...S.c); light.layers.enableAll(); scene.add(light, light.target);

  const gl = renderer.getContext(); gl.getExtension("EXT_float_blend"); gl.getExtension("EXT_color_buffer_float");
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
  const tiny = new THREE.WebGLRenderTarget(4, 4);
  const acc = cfg.hills.map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }));
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vs = "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}";
  const quad = (mat) => { const s = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; s.add(m); return s; };
  const addMat = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, vertexShader: vs, fragmentShader: "uniform sampler2D t;varying vec2 v;void main(){vec4 c=texture2D(t,v);gl_FragColor=vec4(min(c.rgb,vec3(5.)),c.a);}", blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false });
  const addScene = quad(addMat);
  renderer.autoClear = false;
  for (const a of acc) { renderer.setRenderTarget(a); renderer.clear(); }

  const Rn = rng(5), n = cfg.passes, right = new THREE.Vector3(), upv = new THREE.Vector3(), fwd = new THREE.Vector3();
  cam.matrixWorld.extractBasis(right, upv, fwd);
  const nSun = Math.round(n * 0.3), nRim = Math.round(n * 0.14), nSky = n - nSun - nRim, L = cfg.light, d = new THREE.Vector3();
  const order = [...Array(nSun).fill(0), ...Array(nRim).fill(1), ...Array(nSky).fill(2)];
  let sky = 0;
  for (let i = 0; i < n; i++) {
    const k = order[i];
    if (k < 2) {
      const src = k ? L.rim : L.sun; d.set(...src.dir).normalize();
      d.x += (Rn() - 0.5) * src.soft; d.y += (Rn() - 0.5) * src.soft; d.z += (Rn() - 0.5) * src.soft;
      light.color.set(src.color); light.intensity = (src.e * n) / (k ? nRim : nSun);
    } else {
      // cosine-weighted dome, warm at the horizon and behind, cool above (Hammersley)
      const u = (sky + 0.5) / nSky; let vdc = 0, bb = 0.5, j = sky; while (j) { if (j & 1) vdc += bb; bb /= 2; j >>= 1; } sky++;
      const r = Math.sqrt(u * 0.985), ph = vdc * Math.PI * 2; d.set(r * Math.cos(ph), Math.sqrt(1 - r * r) + 0.04, r * Math.sin(ph));
      light.color.set(L.zenith).lerp(C(L.horizon), Math.pow(r, 2.2));
      light.intensity = ((L.sky * n) / nSky) * (0.55 + 1.1 * ss(-0.4, 0.9, -d.x * 0.6 + d.z * 0.5)) / Math.max(0.35, d.y) ;
    }
    d.normalize(); light.position.copy(light.target.position).addScaledVector(d, 200); light.updateMatrixWorld(); light.target.updateMatrixWorld();
    // lens: a small aperture around the eye, focused at cfg.focus
    const ar = Math.sqrt(Rn()) * cfg.aperture, an = Rn() * 6.2832;
    cam.position.copy(eye); cam.lookAt(at); cam.clearViewOffset();
    const ox = Math.cos(an) * ar, oy = Math.sin(an) * ar, fpx = h / 2 / Math.tan((cfg.fov * Math.PI) / 360);
    cam.position.addScaledVector(right, ox).addScaledVector(upv, oy);
    cam.setViewOffset(w, h, Rn() - 0.5 - (ox / cfg.focus) * fpx, Rn() - 0.5 + (oy / cfg.focus) * fpx, w, h);
    cam.updateMatrixWorld();
    cam.layers.enableAll(); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(tiny); renderer.clear(); renderer.render(scene, cam);
    for (let a = 0; a < acc.length; a++) {
      cam.layers.set(a + 1);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(acc[a]); renderer.render(addScene, fsCam);
    }
    if (i % 10 === 9) { gl.finish(); await new Promise((r) => setTimeout(r)); }
  }
  // develop: exposure, a gentle filmic curve, sRGB, straight alpha; `haze` sets far hills back in the morning air
  const dev = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, n: { value: n }, ex: { value: cfg.exposure }, hz: { value: new THREE.Vector4() } },
    vertexShader: vs, depthTest: false, blending: THREE.NoBlending,
    fragmentShader: `uniform sampler2D t;uniform float n,ex;uniform vec4 hz;varying vec2 v;
      vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec4 c=texture2D(t,v)/n;vec3 k=c.a>.0005?c.rgb/c.a:vec3(0.);k=film(k*ex*.72);
      k=mix(k,hz.rgb,hz.a);k=mix(k*12.92,1.055*pow(max(k,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,k));gl_FragColor=vec4(k,clamp(c.a,0.,1.));}`,
  });
  const devScene = quad(dev), out = [];
  const rt8 = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), buf = new Uint8Array(w * h * 4), cv = document.createElement("canvas"); cv.width = w; cv.height = h; const cx = cv.getContext("2d");
  for (let a = 0; a < acc.length; a++) {
    const hz = C(cfg.hills[a].haze?.[0] ?? "#000"); dev.uniforms.hz.value.set(hz.r, hz.g, hz.b, cfg.hills[a].haze?.[1] ?? 0); dev.uniforms.t.value = acc[a].texture; dev.uniforms.ex.value = cfg.exposure * (cfg.hills[a].gain ?? 1);
    renderer.setRenderTarget(rt8); renderer.clear(); renderer.render(devScene, fsCam); renderer.readRenderTargetPixels(rt8, 0, 0, w, h, buf);
    const im = cx.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    cx.putImageData(im, 0, 0); out.push(cv.toDataURL("image/png"));
  }
  return { layers: out, counts, gpu: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) };
}
