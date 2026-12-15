/**
 * Bakes the Anatomy glass's pour (ADR 0033) with the glass-bowl experiment's Rapier physics: the same glass (a fixed
 * body of thick cuboids along the inner sphere over a base disc), the same simplified colliders, friction, restitution,
 * damping, CCD and sideways-speed cap. The pieces of POUR are dropped one by one above the rim, in the order they leave
 * the hero's stone; every frame is recorded at 60 Hz until the glass has settled.
 *
 * The website plays the recording back against scroll position, so the pour is identical on every visit and runs
 * backwards exactly when the visitor scrolls back. Several seeds are tried; the first that keeps every piece inside the
 * glass and fills it well is written to public/models/pour/pour.bin.
 *
 *   node_modules/.bin/tsx scripts/bake-glass-pour.ts
 */
import fs from "node:fs";
import path from "node:path";
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { BASE_Y, CY, EXTENT, POUR, RIM_ANGLE, RIM_Y, RIN, WALL, colliderData, encodeBake, seeded, type Kind } from "../src/components/home/pour/seed-kit";

const FPS = 60;
const GLASS_SCALE = 1.55; // pieces in the glass, relative to the bowl experiment's
const GAP = 0.12; // seconds between drops
const DROP_Y = RIM_Y + 1.7;
const DROP_SPEED = 5.5;

type Result = { seed: number; buf: ArrayBuffer; outside: number; poke: number; fill: number; settle: number; frames: number };

function bake(seed: number, data: ReturnType<typeof colliderData>): Result {
  const rnd = seeded(seed);
  const r = (a: number, b: number) => a + rnd() * (b - a);
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  world.timestep = 1 / FPS;
  world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -0.5, 0).setFriction(0.9));
  const bowlBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.12, 0.5).setTranslation(0, BASE_Y - 0.12, 0).setFriction(0.45).setRestitution(0.12), bowlBody);
  {
    // (the top band runs a little above the rim: an unseen lip that keeps a piece bouncing off a full bowl in it)
    const BANDS = 13, SECTORS = 36, TH = 0.16, INSET = 0.006, A0 = THREE.MathUtils.degToRad(6);
    const dTh = (RIM_ANGLE + 0.12 - A0) / BANDS;
    const dPh = (Math.PI * 2) / SECTORS;
    const P = new THREE.Vector3(), nIn = new THREE.Vector3(), tPh = new THREE.Vector3(), z = new THREE.Vector3();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let b = 0; b < BANDS; b++) {
      const th = A0 + dTh * (b + 0.5);
      for (let k = 0; k < SECTORS; k++) {
        const ph = dPh * (k + 0.5);
        P.set(RIN * Math.sin(th) * Math.cos(ph), CY - RIN * Math.cos(th), RIN * Math.sin(th) * Math.sin(ph));
        nIn.set(-P.x, CY - P.y, -P.z).normalize();
        tPh.set(-Math.sin(ph), 0, Math.cos(ph));
        z.crossVectors(tPh, nIn);
        q.setFromRotationMatrix(m4.makeBasis(tPh, nIn, z));
        const c = P.clone().addScaledVector(nIn, INSET - TH);
        const hx = RIN * Math.sin(th) * (dPh / 2) * 1.14 + 0.02;
        const hz = RIN * (dTh / 2) * 1.14;
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, TH, hz).setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setFriction(0.45).setRestitution(0.12),
          bowlBody,
        );
      }
    }
  }

  const colliders = (kind: Kind, s: number): RAPIER.ColliderDesc[] => {
    switch (kind) {
      case "dateA":
      case "dateB":
        return [RAPIER.ColliderDesc.capsule(0.3 * s, 0.29 * s).setFriction(0.85).setRestitution(0.1)];
      case "almond": {
        const pts = data.almondHull.map((v) => v * s * 1.03);
        return [(RAPIER.ColliderDesc.convexHull(pts) ?? RAPIER.ColliderDesc.capsule(0.16 * s, 0.2 * s)).setFriction(0.75).setRestitution(0.14)];
      }
      case "cashew":
        return data.cashewBalls.map((b) => RAPIER.ColliderDesc.ball(b.r * s).setTranslation(b.x * s, b.y * s, 0).setFriction(0.75).setRestitution(0.12));
      case "pistachio":
        return [RAPIER.ColliderDesc.capsule(0.115 * s, 0.155 * s).setFriction(0.7).setRestitution(0.15)];
      case "pumpkin":
        return [RAPIER.ColliderDesc.roundCuboid(0.095 * s, 0.17 * s, 0.018 * s, 0.026 * s).setFriction(0.6).setRestitution(0.1)];
      case "sunflower":
        return [RAPIER.ColliderDesc.roundCuboid(0.05 * s, 0.12 * s, 0.024 * s, 0.024 * s).setFriction(0.6).setRestitution(0.1)];
    }
  };

  const pieces = POUR.map((kind, i) => ({
    kind,
    s: GLASS_SCALE * r(0.93, 1.07),
    t: i * GAP + r(0, 0.03),
    v: [r(-0.25, 0.25), -DROP_SPEED * r(0.95, 1.05), r(-0.25, 0.25)] as [number, number, number],
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    w: { x: r(-4, 4), y: r(-3, 3), z: r(-4, 4) },
    body: null as RAPIER.RigidBody | null,
  }));

  // a drop point clear of the pieces still falling (two pieces born overlapping would be thrown apart by the solver)
  const dropPoint = (p: (typeof pieces)[number]) => {
    let best = { x: 0, z: 0, gap: -1 };
    for (let tries = 0; tries < 10; tries++) {
      const a = r(0, Math.PI * 2);
      const rad = Math.sqrt(rnd()) * 0.7;
      const c = { x: Math.cos(a) * rad, z: Math.sin(a) * rad, gap: Infinity };
      for (const o of pieces) {
        if (!o.body) continue;
        const t = o.body.translation();
        if (t.y < RIM_Y) continue;
        c.gap = Math.min(c.gap, Math.hypot(t.x - c.x, t.y - DROP_Y, t.z - c.z));
      }
      if (c.gap > best.gap) best = c;
      if (c.gap > 1.3) break;
    }
    p.pos.set(best.x, DROP_Y, best.z);
    p.quat.setFromEuler(new THREE.Euler(r(0, Math.PI * 2), r(0, Math.PI * 2), r(0, Math.PI * 2)));
  };
  // every drop pose is fixed up front from the seed, so the recording starts with each piece's drop pose
  for (const p of pieces) dropPoint(p);

  const spawn = (p: (typeof pieces)[number]) => {
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(p.pos.x, p.pos.y, p.pos.z)
      .setRotation({ x: p.quat.x, y: p.quat.y, z: p.quat.z, w: p.quat.w })
      .setLinvel(p.v[0], p.v[1], p.v[2])
      .setAngvel(p.w)
      .setLinearDamping(0.05)
      .setAngularDamping(0.45)
      .setCcdEnabled(true)
      .setCanSleep(true);
    p.body = world.createRigidBody(desc);
    for (const c of colliders(p.kind, p.s)) world.createCollider(c, p.body);
  };

  // food tumbles, it is never flung
  const MAX_SIDEWAYS = 3;
  const tame = () => {
    for (const p of pieces) {
      const b = p.body;
      if (!b || b.isSleeping()) continue;
      const v = b.linvel();
      const h = Math.hypot(v.x, v.z);
      if (h > MAX_SIDEWAYS) b.setLinvel({ x: (v.x / h) * MAX_SIDEWAYS, y: Math.min(v.y, 3), z: (v.z / h) * MAX_SIDEWAYS }, false);
      else if (v.y > 3) b.setLinvel({ x: v.x, y: 3, z: v.z }, false);
    }
  };
  const quiet = () =>
    pieces.every((p) => {
      const b = p.body;
      if (!b || b.isSleeping()) return true;
      const v = b.linvel();
      const w = b.angvel();
      return v.x * v.x + v.y * v.y + v.z * v.z + 0.05 * (w.x * w.x + w.y * w.y + w.z * w.z) < 0.004;
    });

  const frames: number[] = [];
  const record = () => {
    for (const p of pieces) {
      if (p.body) {
        const t = p.body.translation();
        const q = p.body.rotation();
        frames.push(t.x, t.y, t.z, q.x, q.y, q.z, q.w);
      } else frames.push(p.pos.x, p.pos.y, p.pos.z, p.quat.x, p.quat.y, p.quat.z, p.quat.w);
    }
  };
  const lastAt = pieces.at(-1)!.t;
  let spawned = 0;
  let step = 0;
  for (;;) {
    const t = step / FPS;
    while (spawned < pieces.length && pieces[spawned].t <= t) spawn(pieces[spawned++]);
    record();
    if (spawned === pieces.length && (t > lastAt + 2.6 || (t > lastAt + 1.2 && quiet()))) break;
    world.step();
    tame();
    step++;
  }
  // ease the very last motion to rest: hold the settled frame for a moment (the scroll range ends on stillness)
  const last = frames.slice(-pieces.length * 7);
  for (let k = 0; k < FPS * 0.25; k++) frames.push(...last);

  // checks: nothing outside the glass, nothing through its wall, how full it is
  const C = new THREE.Vector3(0, CY, 0);
  let outside = 0;
  let poke = 0;
  const ys: number[] = [];
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const pt = new THREE.Vector3();
  pieces.forEach((p, i) => {
    const o = frames.length - pieces.length * 7 + i * 7;
    v.set(frames[o], frames[o + 1], frames[o + 2]);
    q.set(frames[o + 3], frames[o + 4], frames[o + 5], frames[o + 6]);
    if (v.distanceTo(C) > RIN + 0.02 && v.y < RIM_Y) outside++;
    if (v.y > RIM_Y + 0.9) outside++; // left perched high above the rim
    ys.push(v.y);
    const [ex, ey, ez] = EXTENT[p.kind];
    for (const [x, y, z] of [[ex, 0, 0], [-ex, 0, 0], [0, ey, 0], [0, -ey, 0], [0, 0, ez], [0, 0, -ez]]) {
      pt.set(x * p.s, y * p.s, z * p.s).applyQuaternion(q).add(v);
      if (pt.y < RIM_Y) poke = Math.max(poke, pt.distanceTo(C) - RIN);
    }
  });
  ys.sort((a, b) => a - b);
  const top = ys[Math.floor(ys.length * 0.9)];
  world.free();
  const nFrames = frames.length / (pieces.length * 7);
  const buf = encodeBake({ fps: FPS, frames: nFrames, pieces: pieces.map(({ kind, s, t, v }) => ({ kind, s, t, v })), data: new Float32Array(frames) });
  return { seed, buf, outside, poke: poke / WALL, fill: (top - BASE_Y) / (RIM_Y - BASE_Y), settle: nFrames / FPS, frames: nFrames };
}

async function main() {
  await RAPIER.init();
  const data = colliderData();
  let pick: Result | null = null;
  for (let seed = 1; seed <= 40 && !pick; seed++) {
    const res = bake(seed * 7717, data);
    console.log(`seed ${res.seed}: outside ${res.outside}, wall poke ${res.poke.toFixed(2)} glass thicknesses, fill ${res.fill.toFixed(2)}, ${res.settle.toFixed(2)} s, ${res.frames} frames`);
    if (res.outside === 0 && res.poke < 1 && res.fill > 0.72) pick = res;
  }
  if (!pick) throw new Error("no seed kept every piece in the glass with a good fill");
  const out = path.join(process.cwd(), "public/models/pour/pour.bin");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(pick.buf));
  console.log(`wrote ${out} (${pick.buf.byteLength} bytes) from seed ${pick.seed}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
