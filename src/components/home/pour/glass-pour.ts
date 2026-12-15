/**
 * The hero-to-Anatomy glass pour (ADR 0033): one scroll-driven sequence.
 *
 * 1. Hero: the pour's pieces rest on the stone's central area (drawn by the hero's own scene, stone-scene.ts).
 * 2. Scroll start: one by one, the centre first, they roll forward, slowly at first, to the stone's front edge.
 * 3. Transition: at the edge this scene takes each piece over (same place, size and orientation on screen) and carries it
 *    down the page on a smooth falling curve (C1-continuous with its roll and with its entry into the glass), turning as
 *    it falls and growing as it comes towards the viewer.
 * 4. Anatomy: the glass from the glass-bowl experiment (ADR 0029; same lathe profile and transmissive material) stands
 *    where the pack used to. Each piece arrives above its rim exactly where and how fast the physics bake drops it.
 * 5. Fill: the recorded Rapier pour (scripts/bake-glass-pour.ts) plays back against scroll position: collisions, small
 *    bounces and settling, identical on every visit; the glass is full and still when it reaches the middle of the screen.
 *
 * Everything is a pure function of the scroll position and the layout, so scrolling back runs it backwards exactly and
 * returning to the hero puts every piece back on the stone.
 *
 * The canvas is transparent, fixed over the page under the header, and drawn only while a piece or the glass is on
 * screen and something moved.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { LiveSpill, SpillLip } from "./bus";
import { BAKE_URL, KINDS, RIM_IN, RIM_OUT, RIM_Y, bowlProfile, decodeBake, foodGeometries, foodMaterials, pieceShade, seeded, smoothstep, spotTexture, type Bake, type Kind } from "./seed-kit";

export type GlassPourOptions = {
  mobile: boolean;
  lite: boolean;
  /** the section's background colour (CSS): what the glass shows through it */
  backdrop: string;
};

export type PourFrame = {
  scrollY: number;
  vw: number;
  vh: number;
  /** the Anatomy section's product slot, in viewport px */
  slot: DOMRect;
  hero: LiveSpill | null;
};

export type GlassPour = {
  update(f: PourFrame): void;
  dispose(): void;
};

/** the glass leans its rim towards the viewer, so the fill is seen from a little above */
const TILT = 0.52;

export async function createGlassPour(view: HTMLCanvasElement, opts: GlassPourOptions): Promise<GlassPour> {
  const { mobile, lite } = opts;
  const res = await fetch(BAKE_URL);
  if (!res.ok) throw new Error(`pour bake: ${res.status}`);
  const bake: Bake = decodeBake(await res.arrayBuffer());
  const n = bake.pieces.length;

  const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true, powerPreference: "default" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // the hero's tone mapping, so a piece keeps its colour as it leaves the stone
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.85; // the hero's exposure
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;
  renderer.setClearColor(0x000000, 0);
  // the glass's refraction pass at half resolution on phones (as in the bowl experiment)
  if ("transmissionResolutionScale" in renderer) (renderer as { transmissionResolutionScale: number }).transmissionResolutionScale = mobile || lite ? 0.5 : 1;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose?.();
  });
  scene.environment = env;
  scene.environmentIntensity = 0.7;

  // light: the hero's product-shoot set, as seen from the camera (a soft key from the upper left, a warm fill, a rim)
  const key = new THREE.DirectionalLight("#fff3e0", 1.4); // in step with the hero key (1.6)
  key.castShadow = true;
  key.shadow.mapSize.set(mobile || lite ? 1024 : 2048, mobile || lite ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.6;
  key.shadow.radius = 4;
  const KEY_DIR = new THREE.Vector3(-0.5, 0.75, 0.45).normalize();
  const fill = new THREE.DirectionalLight("#ffe6c4", 0.7);
  fill.position.set(0.7, 0.3, 0.65);
  const rim = new THREE.DirectionalLight("#f4f6ff", 0.8);
  rim.position.set(0.2, 0.6, -0.8);
  const sky = new THREE.HemisphereLight("#fff9ee", "#a8916a", 0.55);
  scene.add(key, key.target, fill, rim, sky);

  // ---- the glass (the bowl experiment's) ----
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const keep = <G extends THREE.BufferGeometry, M extends THREE.Material>(g: G, m: M) => {
    geos.push(g);
    mats.push(m);
    return new THREE.Mesh(g, m);
  };
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    metalness: 0,
    roughness: 0.035,
    transmission: 1,
    thickness: 0.2,
    ior: 1.5,
    attenuationColor: new THREE.Color("#e2eee4"),
    attenuationDistance: 2.4,
    specularIntensity: 1,
    envMapIntensity: 1.35,
    dispersion: mobile || lite ? 0 : 0.12,
  });
  const glass = new THREE.Group();
  const bowl = keep(new THREE.LatheGeometry(bowlProfile(mobile ? 22 : 30), mobile ? 72 : 112), glassMat);
  const band = keep(
    new THREE.TorusGeometry((RIM_IN + RIM_OUT) / 2, 0.03, 10, mobile ? 96 : 160),
    new THREE.MeshStandardMaterial({ color: "#c2a15a", metalness: 1, roughness: 0.3 }),
  );
  band.rotation.x = Math.PI / 2;
  band.position.y = RIM_Y + (RIM_OUT - RIM_IN) / 2 - 0.004;
  const contactTex = spotTexture([[0, 0.34], [0.2, 0.4], [0.3, 0.5], [0.36, 0.2], [0.62, 0.08], [1, 0]], "18,14,8");
  const contact = keep(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.8 }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.004;
  contact.renderOrder = -1;
  glass.add(contact, bowl, band);
  scene.add(glass);
  // behind the glass, a panel of the section's own colour (untouched by tone mapping, so it matches the page exactly):
  // the glass's refraction pass needs something behind it to bend, or the transparent canvas reads as a tinted bowl
  const backdropMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(opts.backdrop), toneMapped: false });
  const backdrop = keep(new THREE.PlaneGeometry(1, 1), backdropMat);
  backdrop.renderOrder = -2;
  scene.add(backdrop);

  // ---- the pieces: one InstancedMesh per kind, positioned in screen space (the camera's units are CSS px) ----
  const geo = foodGeometries(mobile || lite ? 0.7 : 1);
  const food = foodMaterials(mobile || lite ? 512 : 1024, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const counts: Partial<Record<Kind, number>> = {};
  const slotOf = bake.pieces.map((p) => (counts[p.kind] = (counts[p.kind] ?? 0) + 1) - 1);
  const meshes = {} as Record<Kind, THREE.InstancedMesh>;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const shade = new THREE.Color();
  for (const kind of KINDS) {
    const c = counts[kind];
    if (!c) continue;
    const im = new THREE.InstancedMesh(geo[kind], food.mat[kind], c);
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    for (let j = 0; j < c; j++) im.setMatrixAt(j, zero);
    meshes[kind] = im;
    scene.add(im);
  }
  bake.pieces.forEach((p, i) => meshes[p.kind].setColorAt(slotOf[i], pieceShade(i, shade)));

  // each piece's own turn while it falls, and its drop pose in the glass (the bake's first frame)
  const rnd = seeded(733);
  const spin = bake.pieces.map(() => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  const dropPos = bake.pieces.map((_, i) => new THREE.Vector3().fromArray(bake.data, i * 7));
  const dropQ = bake.pieces.map((_, i) => new THREE.Quaternion().fromArray(bake.data, i * 7 + 3).normalize());

  // ---- camera: a long lens over the whole viewport, 1 unit = 1 CSS px on the plane z = 0 ----
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  let vw = 0;
  let vh = 0;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, mobile || lite ? 1.5 : 2);
  const resize = (w: number, h: number) => {
    vw = w;
    vh = h;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  // ---- the timeline (scroll px), recomputed from the layout on every frame ----
  const roll0 = new Float32Array(n);
  const roll1 = new Float32Array(n);
  const arrive = new Float32Array(n);
  let yArr0 = 0;
  let pxPerSec = 1;
  const rollT = new Float32Array(n);
  const plan = (scrollY: number, slot: DOMRect, linked: boolean) => {
    const slotDocCenter = slot.top + slot.height / 2 + scrollY;
    if (!linked) {
      // on its own (ADR 0034): from the scroll position at which the glass's middle is 85% of the way down the screen
      // (an empty glass in view) to the one at which it is at 45% (full and still); each piece falls for a fifth of a
      // screen of scroll from above the screen into the glass. Never already under way when the page opens.
      const at = (frac: number) => slotDocCenter - vh * frac;
      const fall = vh * 0.16;
      yArr0 = Math.max(at(0.85), fall + 4);
      const yEnd = Math.max(at(0.45), yArr0 + vh * 0.3);
      pxPerSec = (yEnd - yArr0) / bake.duration;
      for (let i = 0; i < n; i++) {
        const a = yArr0 + bake.pieces[i].t * pxPerSec;
        roll1[i] = a - fall;
        roll0[i] = roll1[i] - 1;
        arrive[i] = a;
      }
      return;
    }
    const centred = slotDocCenter - vh / 2;
    const mouthDoc = slotDocCenter - slot.height * 0.3;
    // the first piece reaches the rim when the glass's mouth is low on the screen; the last has settled when the glass
    // is in the middle of the screen
    yArr0 = Math.max(mouthDoc - vh * 0.86, vh * 0.22);
    const yEnd = Math.max(centred, yArr0 + vh * 0.3);
    pxPerSec = (yEnd - yArr0) / bake.duration;
    for (let i = 0; i < n; i++) {
      const a = yArr0 + bake.pieces[i].t * pxPerSec;
      const fall = Math.min(vh * 0.42, Math.max(vh * 0.14, a * 0.6));
      const r1 = Math.max(vh * 0.07, a - fall);
      const r0 = Math.max(vh * (0.01 + i * 0.006), r1 - vh * 0.2);
      roll0[i] = Math.min(r0, r1 - vh * 0.05);
      roll1[i] = r1;
      arrive[i] = Math.max(a, r1 + vh * 0.08);
    }
  };

  // ---- placing things ----
  const gPos = new THREE.Vector3();
  const gQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TILT);
  let ppu = 1;
  const placeGlass = (slot: DOMRect) => {
    // the glass across the slot's width (within its height), its middle on the slot's middle
    ppu = Math.max(1, Math.min((slot.width * 0.98) / (2 * RIM_OUT), (slot.height * 0.95) / 3.6));
    const cx = slot.left + slot.width / 2 - vw / 2;
    const cy = vh / 2 - (slot.top + slot.height / 2);
    gPos.set(0, 0.8 * ppu, 0).applyQuaternion(gQ);
    gPos.set(cx - gPos.x, cy - gPos.y, -gPos.z);
    glass.position.copy(gPos);
    glass.quaternion.copy(gQ);
    glass.scale.setScalar(ppu);
    glass.updateMatrixWorld(true);
    // three.js scales the glass's thickness with the object, not its attenuation distance: keep the experiment's tint
    glassMat.attenuationDistance = 2.4 * ppu;
    // the key light follows the glass (its shadows fall inside it)
    key.target.position.copy(gPos);
    key.position.copy(gPos).addScaledVector(KEY_DIR, 3000);
    key.target.updateMatrixWorld();
    const r = ppu * 3.4;
    Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 6000 });
    key.shadow.camera.updateProjectionMatrix();
    // the backdrop: behind the whole glass, inside the slot
    const depth = 3 * ppu;
    const grow = (camera.position.z + depth) / camera.position.z;
    backdrop.position.set(cx, cy, -depth);
    backdrop.scale.set(Math.min(slot.width, 2 * RIM_OUT * ppu * 1.2) * grow, Math.min(slot.height, 3.9 * ppu) * grow, 1);
    backdrop.updateMatrixWorld();
  };

  const lip: SpillLip = { x: 0, y: 0, vx: 0, vy: 0, ppu: 1, qx: 0, qy: 0, qz: 0, qw: 1 };
  const m4 = new THREE.Matrix4();
  const lm = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion();
  const qs = new THREE.Quaternion();
  const s3 = new THREE.Vector3();
  const P0 = new THREE.Vector3();
  const M0 = new THREE.Vector3();
  const P1 = new THREE.Vector3();
  const M1 = new THREE.Vector3();
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();

  /** the bake at time t (s): piece i's local pose, interpolated between its 60 Hz frames */
  const sample = (i: number, t: number, outP: THREE.Vector3, outQ: THREE.Quaternion) => {
    const f = Math.max(0, Math.min(bake.frames - 1, t * bake.fps));
    const f0 = Math.floor(f);
    const f1 = Math.min(bake.frames - 1, f0 + 1);
    const k = f - f0;
    const o0 = (f0 * n + i) * 7;
    const o1 = (f1 * n + i) * 7;
    pa.fromArray(bake.data, o0);
    pb.fromArray(bake.data, o1);
    outP.lerpVectors(pa, pb, k);
    qa.fromArray(bake.data, o0 + 3);
    qb.fromArray(bake.data, o1 + 3);
    outQ.slerpQuaternions(qa, qb, k).normalize();
  };

  const stats = { rest: 0, roll: 0, fall: 0, glass: 0, settled: false };
  let last = "";
  let shown = false;
  let disposed = false;

  const update = (fr: PourFrame) => {
    if (disposed) return;
    if (fr.vw !== vw || fr.vh !== vh) resize(fr.vw, fr.vh);
    const slot = fr.slot;
    if (!slot.width || !slot.height) return;
    plan(fr.scrollY, slot, !!fr.hero);
    const y = fr.scrollY;

    // the stone's part: roll progress for each piece
    for (let i = 0; i < n; i++) rollT[i] = Math.max(0, Math.min(1, (y - roll0[i]) / (roll1[i] - roll0[i])));
    const hero = fr.hero;
    hero?.spill.set(rollT);
    const heroRect = hero?.canvas.getBoundingClientRect();

    placeGlass(slot);
    const S = (y - yArr0) / pxPerSec; // bake time
    stats.rest = stats.roll = stats.fall = stats.glass = 0;
    let falling = false;
    for (let i = 0; i < n; i++) {
      const piece = bake.pieces[i];
      const im = meshes[piece.kind];
      const j = slotOf[i];
      if (y < roll1[i]) {
        im.setMatrixAt(j, zero);
        if (y <= roll0[i]) stats.rest++;
        else stats.roll++;
        continue;
      }
      if (y < arrive[i]) {
        // falling: a cubic Hermite from the stone's edge (its rolling speed) to the drop point above the rim (the bake's
        // drop speed), both in screen space and both moving with the page
        falling = true;
        stats.fall++;
        const span = arrive[i] - roll1[i];
        const u = (y - roll1[i]) / span;
        // the drop: its place, orientation and speed in the glass, in screen units
        P1.copy(dropPos[i]).applyMatrix4(glass.matrixWorld);
        q1.copy(gQ).multiply(dropQ[i]);
        M1.fromArray(piece.v).applyQuaternion(gQ).multiplyScalar((ppu / pxPerSec) * span);
        let s0 = ppu * piece.s;
        let grow = 1;
        if (hero && heroRect && hero.spill.lip(i, lip)) {
          P0.set(heroRect.left + lip.x - vw / 2, vh / 2 - (heroRect.top + lip.y), 0);
          const rs = span / Math.max(1, roll1[i] - roll0[i]);
          M0.set(lip.vx * rs, -lip.vy * rs, 0);
          q0.set(lip.qx, lip.qy, lip.qz, lip.qw);
          s0 = lip.ppu;
        } else {
          // on its own (ADR 0034): the piece appears a little above the glass, inside the section (growing from nothing
          // as it starts to fall: nothing comes from the hero or from off the screen) and drops in
          P0.set(P1.x + spin[i].x * ppu * 0.6, P1.y + vh * 0.12, P1.z);
          M0.set(0, 0, 0);
          q0.copy(q1);
          grow = smoothstep(0, 0.35, u);
        }
        const u2 = u * u;
        const u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1;
        const h10 = u3 - 2 * u2 + u;
        const h01 = -2 * u3 + 3 * u2;
        const h11 = u3 - u2;
        p.set(0, 0, 0).addScaledVector(P0, h00).addScaledVector(M0, h10).addScaledVector(P1, h01).addScaledVector(M1, h11);
        q.slerpQuaternions(q0, q1, u).multiply(qs.setFromAxisAngle(spin[i], Math.PI * 2 * u));
        const sc = (s0 + (ppu * piece.s - s0) * smoothstep(0, 1, u)) * grow;
        im.setMatrixAt(j, m4.compose(p, q, s3.setScalar(sc)));
        continue;
      }
      // in the glass: the recorded physics
      stats.glass++;
      sample(i, S, p, q);
      lm.compose(p, q, s3.setScalar(piece.s));
      im.setMatrixAt(j, m4.multiplyMatrices(glass.matrixWorld, lm));
    }
    for (const k of KINDS) if (meshes[k]) meshes[k].instanceMatrix.needsUpdate = true;
    // development only: each piece's place on screen (px) and phase, for the browser's smoothness checks
    if (process.env.NODE_ENV !== "production") {
      const dbg: [number, string, number, number][] = [];
      const v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const phase = y < roll1[i] ? (y <= roll0[i] ? "rest" : "roll") : y < arrive[i] ? "fall" : "glass";
        if (phase === "rest" || phase === "roll") {
          dbg.push([i, phase, NaN, NaN]); // drawn by the hero's scene
          continue;
        }
        meshes[bake.pieces[i].kind].getMatrixAt(slotOf[i], m4);
        v.setFromMatrixPosition(m4).project(camera);
        dbg.push([i, phase, ((v.x + 1) / 2) * vw, ((1 - v.y) / 2) * vh]);
      }
      (window as unknown as { __vvPour?: unknown }).__vvPour = { y, pieces: dbg, lips: hero && heroRect ? Array.from({ length: n }, (_, i) => (hero.spill.lip(i, lip) ? [heroRect.left + lip.x, heroRect.top + lip.y] : null)) : null };
    }
    stats.settled = S >= bake.duration;

    // draw only when something on screen moved
    const glassOn = slot.bottom > -vh * 0.1 && slot.top < vh * 1.1;
    const visible = glassOn || falling;
    view.dataset.pour = `rest:${stats.rest} roll:${stats.roll} fall:${stats.fall} glass:${stats.glass} settled:${stats.settled ? 1 : 0}`;
    const sig = visible ? `${Math.round(y * 4)}|${vw}|${vh}|${Math.round(slot.top)}|${Math.round(slot.left)}|${Math.round(slot.width)}|${heroRect ? Math.round(heroRect.top) : ""}` : "off";
    if (sig === last) return;
    last = sig;
    if (!visible) {
      if (shown) {
        renderer.clear();
        view.style.visibility = "hidden";
        shown = false;
      }
    } else {
      if (!shown) {
        view.style.visibility = "visible";
        shown = true;
      }
      renderer.render(scene, camera);
    }
  };

  // warm-up: every texture uploaded and every shader (shadow and refraction passes included) compiled before use
  resize(window.innerWidth, window.innerHeight);
  await renderer.compileAsync(scene, camera).catch(() => undefined);

  return {
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const k of KINDS) meshes[k]?.dispose();
      for (const g of [...geos, ...Object.values(geo)]) g.dispose();
      for (const m of mats) m.dispose();
      food.dispose();
      contactTex.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
