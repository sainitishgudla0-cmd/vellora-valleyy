/**
 * The homepage preloader's 3D scene: Velora Valley coins fall onto a table under real rigid-body physics and pile up,
 * then the Velora Valley coin lands on top.
 *
 * - Rendering is Three.js. Each regular coin is its own mesh (sharing one geometry and edge material): a cylinder with
 *   visible thickness, a dark bark reeded edge and printed, embossed faces carrying that coin's product photograph. The
 *   brand coin is its own mesh, with a gold band inside a dark rim, a forest face and the official mark asset.
 * - Physics is Rapier (WASM). Each coin is a dynamic rounded cylinder (gravity, collisions, friction, restitution,
 *   angular velocity, CCD for the thin bodies) that falls from its own randomised height, tilt, spin and velocity.
 *   Bodies are created only when their coin drops, and stepping stops for good once the pile has settled, so nothing
 *   jitters forever and the CPU goes quiet.
 * - Light: a warm key light with soft shadows, a generated studio environment for the metal, and a floor plane that
 *   only receives shadows (the page's cream shows through).
 * - Exit: the floor is taken away and the coins are released from the top of the pile down, each at its own moment
 *   with its own push (down and away from the camera) and tumble, so they cascade out of the frame under real physics;
 *   the VV coin goes last.
 *
 * Loading: the module is imported early (as soon as the intro's own code loads) and starts compiling Rapier's
 * WebAssembly at once, in parallel with hydration. Images are decoded and the lettering font is loaded before the faces
 * are drawn; every texture is uploaded and every shader compiled before the first coin drops. Rendering pauses while
 * the tab is hidden, and the resolution steps down if frames run slow. `dispose()` frees every GPU and WASM resource.
 */
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { prepareValley, type HeroPackSpot, type ValleyFinale } from "./valley-finale";

/** Rapier's WebAssembly starts compiling the moment this module loads (a failure surfaces in createCoinScene) */
const engine = RAPIER.init();
engine.catch(() => {});

export type CoinSceneOptions = {
  /** smaller pile, textures, shadow map and render resolution */
  mobile: boolean;
  /** the brand marks, from the project assets (never redrawn) */
  marks: { forest: string; cream: string };
  /** font family for the rim lettering (the site's display face) */
  font: string;
  /** one product photograph per regular coin, most important first (the first `COUNT` are used) */
  products: CoinPhoto[];
  /** the hero's pack photographs (slug + image): given, the finale is the valley (valley-finale.ts) */
  valleyPacks?: { slug: string; src: string }[];
};

export type CoinScene = {
  /** drop the coins; resolves once the pile (brand coin included) has come to rest */
  play(onProgress: (p: number) => void): Promise<void>;
  /** 0..1: a subtle push-in while the VV coin presents itself */
  setFocus(p: number): void;
  /**
   * Starts the exit: the floor goes and the pile is held in place until each coin is released. Returns the release
   * order (coin ids, top of the pile first; the VV coin last) for the caller to stagger with `release`.
   */
  beginExit(): number[];
  /** releases one coin: it falls with its own push down and away from the camera, and its own tumble */
  release(id: number): void;
  /** 0..1 over the exit: the camera follows the cascade a little and the floor's shadows fade */
  setExit(p: number): void;
  /** the valley finale is built and ready (false: use the cascade exit) */
  hasValley: boolean;
  /** starts the valley finale (instead of `beginExit`): `spots` are the hero's packs on screen */
  startValley(spots: HeroPackSpot[]): void;
  dispose(): void;
};

const R = 1; // coin radius (world units)
const T = 0.15; // coin thickness
const C = {
  forest: "#13402d",
  forestDeep: "#0b2a1d",
  forestLogo: "#1b5a36",
  cream: "#f5efe4",
  creamLight: "#fbf8f1",
  gold: "#e6ac16",
  goldLight: "#f4cb4d",
  goldDeep: "#c18d06",
  butter: "#f7e7b2",
  // the coins' borders (rim rings and reeded edge): the brand's dark bark brown
  bark: "#4a3526",
  barkDeep: "#2c2016",
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function loadImage(src: string, ms: number): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const done = (v: HTMLImageElement | null) => {
      window.clearTimeout(timer);
      img.onload = img.onerror = null;
      resolve(v);
    };
    const timer = window.setTimeout(() => done(null), ms);
    // decoded off the main thread before it is drawn, so drawing it costs nothing
    img.onload = () => (img.naturalWidth ? img.decode().then(() => done(img), () => done(img)) : done(null));
    img.onerror = () => done(null);
    img.src = src;
  });
}

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

/** letters set around a circle, reading clockwise along the top */
function ringText(g: CanvasRenderingContext2D, text: string, radius: number, size: number, font: string, color: string) {
  g.save();
  g.fillStyle = color;
  g.font = `700 ${size}px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const chars = [...text];
  const widths = chars.map((ch) => g.measureText(ch).width + size * 0.12);
  const total = widths.reduce((a, b) => a + b, 0);
  const scale = (Math.PI * 2 * radius) / total; // spread to fill the whole ring
  let a = -Math.PI / 2;
  chars.forEach((ch, i) => {
    const w = widths[i] * scale;
    const mid = a + w / 2 / radius;
    g.save();
    g.rotate(mid + Math.PI / 2);
    g.translate(0, -radius);
    g.fillText(ch, 0, 0);
    g.restore();
    a += w / radius;
  });
  g.restore();
}

type Mark = { src: CanvasImageSource; w: number; h: number };

function drawMark(g: CanvasRenderingContext2D, m: Mark, box: number, dy: number) {
  const k = Math.min(box / m.w, (box * 0.9) / m.h);
  const w = m.w * k;
  const h = m.h * k;
  g.drawImage(m.src, -w / 2, -h / 2 + dy, w, h);
}

const asMark = (img: HTMLImageElement): Mark => ({ src: img, w: img.naturalWidth, h: img.naturalHeight });

/** the mark's silhouette in one colour, same proportions (for the emboss map) */
function markSilhouette(m: Mark, color: string): Mark {
  const w = 512;
  const h = Math.max(1, Math.round((512 * m.h) / m.w));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.drawImage(m.src, 0, 0, w, h);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  return { src: c, w, h };
}

type FaceMaps = { map: HTMLCanvasElement; bump: HTMLCanvasElement; pbr: HTMLCanvasElement };

/**
 * One coin face: colour, emboss (bump) and metal/roughness maps, drawn at `size`. Metal/roughness are packed the way
 * MeshStandardMaterial reads them (roughness in green, metalness in blue).
 */
function drawFace(kind: "coin" | "brand", size: number, font: string, img: HTMLImageElement | null): FaceMaps {
  const mark = img ? asMark(img) : null;
  const r = size / 2;
  const [map, g] = canvas(size);
  const [bump, b] = canvas(size);
  const [pbr, p] = canvas(size);
  for (const x of [g, b, p]) x.translate(r, r);
  const disc = (x: CanvasRenderingContext2D, rad: number, fill: string | CanvasGradient) => {
    x.beginPath();
    x.arc(0, 0, rad, 0, Math.PI * 2);
    x.fillStyle = fill;
    x.fill();
  };
  const ring = (x: CanvasRenderingContext2D, rad: number, w: number, stroke: string, dash?: number[]) => {
    x.save();
    x.beginPath();
    x.arc(0, 0, rad, 0, Math.PI * 2);
    x.lineWidth = w;
    x.strokeStyle = stroke;
    if (dash) x.setLineDash(dash);
    x.stroke();
    x.restore();
  };
  // pbr base: printed enamel (semi-matte, not metal); gold parts are metal
  const ENAMEL = "rgb(0,150,20)";
  const METAL = "rgb(0,80,255)";
  const LOW = "#202020"; // emboss: recessed
  const HIGH = "#ffffff"; // emboss: raised

  if (kind === "coin") {
    // forest band with cream lettering, a dark bark edge ring, a cream field carrying the forest mark (or a product)
    disc(p, r, ENAMEL);
    disc(b, r, "#808080");
    const band = g.createRadialGradient(0, 0, r * 0.7, 0, 0, r);
    band.addColorStop(0, C.forest);
    band.addColorStop(1, C.forestDeep);
    disc(g, r, band);
    ring(g, r * 0.975, r * 0.05, C.barkDeep);
    ring(p, r * 0.975, r * 0.05, METAL);
    ring(b, r * 0.975, r * 0.05, HIGH);
    ringText(g, "VELORA VALLEY • NATURE’S FINEST • STRAIGHT FROM THE VALLEY • ", r * 0.868, r * 0.1, font, C.cream);
    ringText(b, "VELORA VALLEY • NATURE’S FINEST • STRAIGHT FROM THE VALLEY • ", r * 0.868, r * 0.1, font, "#d8d8d8");
    ring(g, r * 0.765, r * 0.018, C.bark);
    ring(p, r * 0.765, r * 0.018, METAL);
    ring(b, r * 0.765, r * 0.018, HIGH);
    const field = g.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.05, 0, 0, r * 0.75);
    field.addColorStop(0, C.creamLight);
    field.addColorStop(1, C.cream);
    disc(g, r * 0.752, field);
    disc(b, r * 0.752, LOW);
    ring(g, r * 0.69, r * 0.008, "rgba(19,64,45,0.35)", [r * 0.02, r * 0.025]);
    if (mark) {
      g.save();
      drawMark(g, mark, r * 1.02, -r * 0.02);
      g.restore();
      b.save();
      b.globalAlpha = 0.8;
      drawMark(b, markSilhouette(mark, HIGH), r * 1.02, -r * 0.02);
      b.restore();
    }
  } else {
    // the brand coin: a polished gold band lettered in forest, a forest field with the cream mark
    disc(p, r, METAL);
    disc(b, r, "#808080");
    const gold = g.createLinearGradient(-r, -r, r, r);
    gold.addColorStop(0, C.butter);
    gold.addColorStop(0.3, C.goldLight);
    gold.addColorStop(0.55, C.goldDeep);
    gold.addColorStop(0.8, C.goldLight);
    gold.addColorStop(1, C.gold);
    disc(g, r, gold);
    // its border ring in the same dark bark as every coin (the gold band inside it is the coin's face)
    ring(g, r * 0.975, r * 0.05, C.barkDeep);
    ring(b, r * 0.975, r * 0.05, HIGH);
    ringText(g, "VELORA VALLEY • ANANTHA FOOD PRODUCTS • ANANTAPUR • ", r * 0.868, r * 0.1, font, C.forestDeep);
    ringText(b, "VELORA VALLEY • ANANTHA FOOD PRODUCTS • ANANTAPUR • ", r * 0.868, r * 0.1, font, "#d8d8d8");
    ringText(p, "VELORA VALLEY • ANANTHA FOOD PRODUCTS • ANANTAPUR • ", r * 0.868, r * 0.1, font, ENAMEL);
    ring(g, r * 0.765, r * 0.022, C.forestDeep);
    ring(p, r * 0.765, r * 0.022, ENAMEL);
    const field = g.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.05, 0, 0, r * 0.76);
    field.addColorStop(0, C.forestLogo);
    field.addColorStop(1, C.forestDeep);
    disc(g, r * 0.752, field);
    disc(p, r * 0.752, ENAMEL);
    disc(b, r * 0.752, LOW);
    ring(g, r * 0.7, r * 0.012, C.goldLight, [r * 0.025, r * 0.02]);
    ring(p, r * 0.7, r * 0.012, METAL, [r * 0.025, r * 0.02]);
    if (mark) {
      drawMark(g, mark, r * 1.05, -r * 0.02);
      b.save();
      b.globalAlpha = 0.85;
      drawMark(b, markSilhouette(mark, HIGH), r * 1.05, -r * 0.02);
      b.restore();
    } else {
      // the mark failed to load: the wordmark in type (never a drawn substitute for the symbol)
      g.fillStyle = C.cream;
      g.font = `700 ${r * 0.2}px ${font}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("VELORA", 0, -r * 0.12);
      g.fillText("VALLEY", 0, r * 0.12);
    }
  }
  return { map, bump, pbr };
}

export type CoinPhoto = { src: string; fit: "contain" | "cover" };

/**
 * A product coin's colour map: the plain coin face (no mark) with the product's photograph in its cream field, inside
 * the dotted ring. Proportions are kept: a cut-out pack ("contain") is shown whole, a photograph ("cover") is centred
 * and fills the field.
 */
function productFace(plain: HTMLCanvasElement, img: HTMLImageElement, fit: CoinPhoto["fit"]): HTMLCanvasElement {
  const size = plain.width;
  const r = size / 2;
  const [c, g] = canvas(size);
  g.drawImage(plain, 0, 0);
  g.translate(r, r);
  const rad = r * 0.69;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const k = fit === "cover" ? (2 * rad) / Math.min(w, h) : (2 * rad * 0.9) / Math.max(w, h);
  g.save();
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.clip();
  g.drawImage(img, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
  g.restore();
  // the dotted ring stays on top, as on the plain coin
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.lineWidth = r * 0.008;
  g.strokeStyle = "rgba(19,64,45,0.35)";
  g.setLineDash([r * 0.02, r * 0.025]);
  g.stroke();
  return c;
}

/** fine vertical reeding for the coin edge (colour + emboss) */
function drawReeding(base: string, dark: string) {
  const [c, g] = canvas(64);
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = dark;
  for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 3, 64);
  const [bc, bg] = canvas(64);
  bg.fillStyle = "#fff";
  bg.fillRect(0, 0, 64, 64);
  bg.fillStyle = "#000";
  for (let x = 0; x < 64; x += 8) bg.fillRect(x, 0, 3, 64);
  return { map: c, bump: bc };
}

export async function createCoinScene(view: HTMLCanvasElement, opts: CoinSceneOptions): Promise<CoinScene> {
  const { mobile } = opts;
  const COUNT = mobile ? 10 : 16;
  const TEX = mobile ? 512 : 1024;

  // the engine, the two marks and the lettering font, in parallel (the marks and the font have their own limits:
  // a face is drawn without them rather than waiting)
  // (each coin's product photograph too: one that does not arrive in time gets the plain coin's forest mark)
  const faces = opts.products.slice(0, COUNT);
  const valleyPacks = opts.valleyPacks ?? [];
  const [, marks, photos, packImgs] = await Promise.all([
    engine,
    Promise.all([loadImage(opts.marks.forest, 2000), loadImage(opts.marks.cream, 2000)]),
    Promise.all(faces.map((f) => loadImage(f.src, 2000))),
    Promise.all(valleyPacks.map((p) => loadImage(p.src, 2500))),
    Promise.race([document.fonts.load(`700 40px ${opts.font}`).catch(() => []), new Promise((r) => setTimeout(r, 800))]),
  ]);
  const [markForest, markCream] = marks;
  performance.mark("vv-intro:assets");

  // renderer: transparent (the overlay's cream ground is the backdrop), capped resolution
  const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true, powerPreference: "default" });
  // ("default", not "high-performance": on dual-GPU laptops that can wake the discrete GPU, a visible pause)
  let ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft filtering is built into PCF since r180 (shadow.radius)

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
  scene.environmentIntensity = 0.55;

  // light: a warm key from the upper left (shadows fall to the lower right), a soft fill from the camera side
  const key = new THREE.DirectionalLight("#fff2dc", 2.6);
  key.position.set(-5, 12, -3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const fill = new THREE.HemisphereLight("#fffaf0", "#d9c7a2", 0.55);
  scene.add(fill);

  // the floor: catches shadows only
  // (no depth write: coins that fall through the floor on the way out stay visible)
  const floorMat = new THREE.ShadowMaterial({ color: "#3b2a12", opacity: 0.2, depthWrite: false });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // materials
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = (c: HTMLCanvasElement, srgb: boolean, repeat?: number) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.set(repeat, 1);
    }
    return t;
  };
  const textures: THREE.Texture[] = [];
  const keep = <X extends THREE.Texture>(t: X) => (textures.push(t), t);
  const faceMaterial = (f: FaceMaps, metal: number) =>
    new THREE.MeshStandardMaterial({
      map: keep(tex(f.map, true)),
      bumpMap: keep(tex(f.bump, false)),
      bumpScale: 1.6,
      roughnessMap: keep(tex(f.pbr, false)),
      metalnessMap: keep(tex(f.pbr, false)),
      roughness: 1,
      metalness: metal,
    });
  const brandFace = faceMaterial(drawFace("brand", TEX, opts.font, markCream), 1);
  // Each regular coin carries its own product: the plain face (band, lettering, rings, field) is drawn once and its
  // emboss and metal/roughness maps are shared; only the colour map differs from coin to coin. A coin whose photograph
  // did not load shows the forest mark, as before.
  const plain = drawFace("coin", TEX, opts.font, null);
  const plainBump = keep(tex(plain.bump, false));
  const plainPbr = keep(tex(plain.pbr, false));
  let markFace: THREE.MeshStandardMaterial | null = null;
  const faceMaterials = faces.map((f, i) => {
    const img = photos[i];
    if (!img) return (markFace ??= faceMaterial(drawFace("coin", TEX, opts.font, markForest), 1));
    return new THREE.MeshStandardMaterial({
      map: keep(tex(productFace(plain.map, img, f.fit), true)),
      bumpMap: plainBump,
      bumpScale: 1.6,
      roughnessMap: plainPbr,
      metalnessMap: plainPbr,
      roughness: 1,
      metalness: 1,
    });
  });
  while (faceMaterials.length < COUNT) faceMaterials.push((markFace ??= faceMaterial(drawFace("coin", TEX, opts.font, markForest), 1)));
  // the reeded edges: dark bark on every coin
  const reedCoin = drawReeding(C.bark, C.barkDeep);
  const reedBrand = drawReeding(C.bark, C.barkDeep);
  const coinEdge = new THREE.MeshStandardMaterial({
    map: keep(tex(reedCoin.map, true, 46)),
    bumpMap: keep(tex(reedCoin.bump, false, 46)),
    bumpScale: 2,
    metalness: 0.9,
    roughness: 0.36,
  });
  performance.mark("vv-intro:textures");
  const brandEdge = new THREE.MeshStandardMaterial({
    map: keep(tex(reedBrand.map, true, 46)),
    bumpMap: keep(tex(reedBrand.bump, false, 46)),
    bumpScale: 2,
    metalness: 1,
    roughness: 0.24,
  });

  // geometry: a cylinder (groups: 0 edge, 1 top face, 2 bottom face)
  const geo = new THREE.CylinderGeometry(R, R, T, mobile ? 48 : 72, 1, false);
  // for tests and debugging: how many coins, and each regular coin's face in drop order ("mark" when its photo failed)
  view.dataset.coinCount = String(COUNT + 1);
  view.dataset.coinFaces = Array.from({ length: COUNT }, (_, i) => (photos[COUNT - 1 - i] ? faces[COUNT - 1 - i].src : "mark")).join("|");
  // one mesh per coin (each has its own product face); the most important products drop last, onto the top of the pile
  const coins = Array.from({ length: COUNT }, (_, i) => {
    const face = faceMaterials[COUNT - 1 - i];
    const m = new THREE.Mesh(geo, [coinEdge, face, face]);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.visible = false;
    m.name = `coin:${faces[COUNT - 1 - i]?.src ?? "mark"}`;
    scene.add(m);
    return m;
  });
  const brand = new THREE.Mesh(geo, [brandEdge, brandFace, brandFace]);
  brand.castShadow = brand.receiveShadow = true;
  brand.visible = false;
  scene.add(brand);

  // physics
  const world = new RAPIER.World({ x: 0, y: -24, z: 0 });
  world.timestep = 1 / 60;
  const floorCollider = world.createCollider(RAPIER.ColliderDesc.cuboid(40, 0.5, 40).setTranslation(0, -0.5, 0).setFriction(0.9).setRestitution(0.1));
  const BEVEL = 0.03;
  const coinCollider = (density: number, restitution: number) =>
    RAPIER.ColliderDesc.roundCylinder(T / 2 - BEVEL, R - BEVEL, BEVEL).setFriction(1).setRestitution(restitution).setDensity(density);
  type Coin = { body: RAPIER.RigidBody | null; at: number; mesh: "pile" | "brand"; index: number };
  const pile: Coin[] = [];

  // drop schedule: staggered, each with its own height, tilt, spin and velocity (seeded per load: never the same pile)
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const STEP = mobile ? 0.12 : 0.1;
  for (let i = 0; i < COUNT; i++) pile.push({ body: null, at: 0.15 + i * STEP + rnd(-0.03, 0.03), mesh: "pile", index: i });
  const BRAND_AT = pile[COUNT - 1].at + 0.45;
  const brandCoin: Coin = { body: null, at: BRAND_AT, mesh: "brand", index: 0 };

  // the pile leans a little as it grows (each coin lands a touch further along), like a stack tipped out by hand
  const leanAngle = rnd(0, Math.PI * 2);
  const lean = { x: Math.cos(leanAngle) * 0.35, z: Math.sin(leanAngle) * 0.25 };
  const speed = (b: RAPIER.RigidBody) => {
    const v = b.linvel();
    return Math.hypot(v.x, v.y, v.z);
  };
  /** the highest coin that has landed (coins still in the air do not count) */
  const topOfPile = () => {
    let top: RAPIER.RigidBody | null = null;
    for (const p of pile) if (p.body && speed(p.body) < 1.5 && (!top || p.body.translation().y > top.translation().y)) top = p.body;
    return top?.translation() ?? { x: 0, y: 0, z: 0 };
  };
  // the brand coin falls without spinning about its axis, its mark already turned upright for the camera
  const UPRIGHT_YAW = Math.PI / 2 + THREE.MathUtils.degToRad(8);

  const spawn = (c: Coin) => {
    const isBrand = c.mesh === "brand";
    const top = topOfPile();
    const k = c.index / Math.max(1, COUNT - 1);
    let x = lean.x * k + rnd(-0.25, 0.25);
    let z = lean.z * k + rnd(-0.25, 0.25);
    let y = Math.max(top.y, 0) + rnd(4.2, 5.6);
    let tilt = rnd(0.05, 0.4);
    let yaw = rnd(0, Math.PI * 2);
    if (isBrand) {
      // straight down onto the top of the pile, nearly flat
      x = top.x;
      z = top.z;
      y = top.y + 3.6;
      tilt = rnd(0.03, 0.08);
      yaw = UPRIGHT_YAW;
    }
    const axis = new THREE.Vector3(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(axis, tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinvel(isBrand ? 0 : rnd(-0.5, 0.5), isBrand ? -3 : rnd(-3.5, -1.5), isBrand ? 0 : rnd(-0.5, 0.5))
      .setAngvel(isBrand ? { x: 0, y: 0, z: 0 } : { x: rnd(-3, 3), y: rnd(-2, 2), z: rnd(-3, 3) })
      .setLinearDamping(0.1)
      .setAngularDamping(isBrand ? 2 : 0.5)
      .setCcdEnabled(true)
      .setCanSleep(true);
    c.body = world.createRigidBody(desc);
    world.createCollider(coinCollider(isBrand ? 1.6 : 1, isBrand ? 0.04 : 0.08), c.body);
    if (isBrand) brand.visible = true;
    else coins[c.index].visible = true;
  };

  // camera: frames the pile, looking down onto the table
  const camera = new THREE.PerspectiveCamera(mobile ? 40 : 30, 1, 0.1, 100);
  const target = new THREE.Vector3(0, 0.9, 0);
  const pileCentre = new THREE.Vector3(0, 0.9, 0);
  const brandPos = new THREE.Vector3();
  let baseDist = 14;
  const resize = () => {
    const w = view.clientWidth || window.innerWidth;
    const h = view.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const W = mobile ? 5.6 : 7.2;
    const H = mobile ? 7.4 : 6.2;
    baseDist = Math.max(H / 2 / tan, W / 2 / (tan * camera.aspect));
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  let t0 = 0; // drop start (s, performance clock)
  let focus = 0;
  let exit = 0;
  // Once the pile is still, the VV coin presents itself: it lifts a little off the pile and levels towards the camera
  // with its mark upright, however it happened to land (physics has stopped by then: nothing else moves).
  const restPos = new THREE.Vector3();
  const restRot = new THREE.Quaternion();
  const presentRot = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(8))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(18)))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
  let rested = false;
  let brandFree = false; // released on the way out: from then on physics moves it
  const present = (f: number) => {
    if (!rested || brandFree) return;
    brand.position.copy(restPos);
    brand.position.y += f * 0.75;
    brand.quaternion.slerpQuaternions(restRot, presentRot, f);
    brandPos.copy(brand.position);
  };
  const focusAt = new THREE.Vector3();
  const place = (now: number) => {
    const t = t0 ? (now - t0) / 1000 : 0;
    const d = easeOut(clamp01(t / (BRAND_AT + 1)));
    const f = easeInOut(focus);
    const x = easeInOut(exit);
    present(f);
    // the camera keeps its focus where the VV coin presented itself, even after it falls away
    if (!brandFree) focusAt.copy(brandPos);
    target.copy(pileCentre).lerp(focusAt, f);
    target.y -= x * 0.9; // follows the cascade down a little
    const elev = THREE.MathUtils.degToRad(lerp(lerp(46, 52, d), 58, f) + x * 4);
    const az = THREE.MathUtils.degToRad(lerp(-10, 4, d) + f * 3);
    const dist = baseDist * lerp(1.08, 1, d) * lerp(1, 0.84, f) * lerp(1, 0.95, x); // a subtle push-in
    camera.position.set(target.x + dist * Math.cos(elev) * Math.sin(az), target.y + dist * Math.sin(elev), target.z + dist * Math.cos(elev) * Math.cos(az));
    camera.lookAt(target);
    floorMat.opacity = 0.2 * (1 - clamp01(exit * 4));
  };

  // the loop: fixed-step physics while anything moves, a render every frame until disposed
  let acc = 0;
  let last = 0;
  let stepping = false;
  let exiting = false;
  let settleAt = 0;
  let progress: ((p: number) => void) | null = null;
  let resolveSettled: (() => void) | null = null;
  let spawned = 0;
  const mean = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const sync = () => {
    let n = 0;
    mean.set(0, 0, 0);
    for (const c of pile) {
      if (!c.body) continue;
      const p = c.body.translation();
      if (!exiting && p.y > -1 && speed(c.body) < 1.5) {
        mean.x += p.x;
        mean.y += p.y;
        mean.z += p.z;
        n++;
      }
      const q = c.body.rotation();
      coins[c.index].position.set(p.x, p.y, p.z);
      coins[c.index].quaternion.set(q.x, q.y, q.z, q.w);
    }
    // the camera looks at the middle of the pile as it grows
    if (n) pileCentre.lerp(aim.set(mean.x / n, Math.max(0.6, (mean.y / n) * 0.8 + 0.4), mean.z / n), 0.04);
    if (brandCoin.body && (!rested || brandFree)) {
      const p = brandCoin.body.translation();
      const q = brandCoin.body.rotation();
      brand.position.set(p.x, p.y, p.z);
      brand.quaternion.set(q.x, q.y, q.z, q.w);
      brandPos.set(p.x, p.y, p.z);
    }
  };
  const settledNow = (t: number) => {
    if (!brandCoin.body) return false;
    if (t > BRAND_AT + 2.4) return true; // a hard limit: never wait on a coin that keeps rocking
    if (t < BRAND_AT + 0.7) return false;
    return brandCoin.body.isSleeping() || brandCoin.body.linvel().y ** 2 + brandCoin.body.angvel().y ** 2 < 0.01;
  };

  // frame-rate management: the resolution steps down (to 1x at the least) if frames keep running slow
  let slowFrames = 0;
  const adapt = (dt: number) => {
    if (dt > 0.026 && dt < 0.1) slowFrames++;
    else if (slowFrames > 0) slowFrames--;
    if (slowFrames > 24 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.25);
      renderer.setPixelRatio(ratio);
      resize();
      slowFrames = 0;
    }
  };

  const frame = (now: number) => {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    adapt(dt);
    if (stepping) {
      const t = (now - t0) / 1000;
      if (!exiting) {
        for (const c of [...pile, brandCoin]) {
          if (!c.body && t >= c.at) {
            spawn(c);
            spawned++;
          }
        }
        progress?.(Math.min(0.96, spawned / (COUNT + 1)));
      }
      // fixed timestep: the simulation advances in equal 1/60 s steps whatever the display's frame rate
      acc += dt;
      let n = 0;
      while (acc >= world.timestep && n < 4) {
        world.step();
        acc -= world.timestep;
        n++;
      }
      if (n === 4) acc = 0; // fell behind (a slow frame): drop the debt rather than spiral
      sync();
      if (!exiting && !settleAt && settledNow(t)) {
        settleAt = now;
        stepping = false; // the pile is still: no more physics, nothing can jitter
        restPos.copy(brand.position);
        restRot.copy(brand.quaternion);
        rested = true;
        progress?.(1);
        resolveSettled?.();
      }
    }
    if (valleyOn) valley!.update(now);
    else place(now);
    renderer.render(scene, camera);
  };

  // Warm-up, while the loading count still shows: upload every texture and compile every shader (shadow pass
  // included), then render one frame with the brand coin out of sight below the floor. The first falling coins and
  // the brand coin's arrival then cost the GPU nothing new (measured before this: 130-420 ms stalls at the drop's start
  // and 70-150 ms when the brand coin appeared).
  for (const t of textures) renderer.initTexture(t);
  brand.position.set(0, -50, 0);
  brand.visible = true;
  for (const m of coins) {
    m.position.set(0, -50, 0);
    m.visible = true;
  }
  place(performance.now());
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  brand.visible = false;
  for (const m of coins) m.visible = false;
  // the valley finale's scene, built and compiled now (hidden), so it costs nothing new when it starts; its warm-up
  // frame is cleared before the browser can show it
  let valley: ValleyFinale | null = null;
  let valleyOn = false;
  const packImages = new Map<string, HTMLImageElement>();
  valleyPacks.forEach((p, i) => packImgs[i] && packImages.set(p.slug, packImgs[i]!));
  if (valleyPacks.length && packImages.size === valleyPacks.length) {
    try {
      valley = prepareValley({
        THREE,
        RAPIER,
        renderer,
        scene,
        camera,
        pmrem,
        key,
        fill,
        floor,
        floorMat,
        world,
        mobile,
        coinMaterials: [...new Set<THREE.Material>([...faceMaterials, brandFace, coinEdge, brandEdge])],
        packImages,
      });
      valley.root.visible = true;
      valley.root.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat?.map) renderer.initTexture(mat.map);
      });
      await renderer.compileAsync(scene, camera);
      renderer.render(scene, camera);
      renderer.clear();
      valley.root.visible = false;
    } catch {
      // no valley: the cascade exit instead (the page is never held up by the finale)
      valley?.dispose();
      valley = null;
    }
  }
  performance.mark("vv-intro:gpu-ready");

  // rendering pauses while the tab is hidden (and resumes without a jump in the simulation)
  let disposed = false;
  const onVisibility = () => {
    if (disposed) return;
    if (document.hidden) renderer.setAnimationLoop(null);
    else {
      last = 0;
      renderer.setAnimationLoop(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) renderer.setAnimationLoop(frame);

  const BRAND_ID = COUNT;
  const bodyOf = (id: number) => (id === BRAND_ID ? brandCoin.body : pile[id]?.body ?? null);
  // the way out: down, and away from the camera
  const away = new THREE.Vector3();

  return {
    play(onProgress) {
      progress = onProgress;
      return new Promise<void>((resolve) => {
        resolveSettled = resolve;
        t0 = performance.now();
        last = 0;
        stepping = true;
      });
    },
    setFocus(p) {
      focus = clamp01(p);
    },
    beginExit() {
      if (exiting) return [];
      exiting = true;
      camera.getWorldDirection(away);
      away.y = 0;
      away.normalize();
      // the pile is held where it lies until each coin is released, and the floor is taken away
      for (const c of pile) c.body?.setBodyType(RAPIER.RigidBodyType.Fixed, false);
      const b = brandCoin.body;
      if (b) {
        b.setBodyType(RAPIER.RigidBodyType.Fixed, false);
        b.setTranslation({ x: brand.position.x, y: brand.position.y, z: brand.position.z }, false);
        b.setRotation({ x: brand.quaternion.x, y: brand.quaternion.y, z: brand.quaternion.z, w: brand.quaternion.w }, false);
      }
      world.removeCollider(floorCollider, false);
      acc = 0;
      last = 0;
      stepping = true;
      // top of the pile first, so each coin tumbles off the ones still below it; the VV coin last
      const order = pile
        .filter((c) => c.body)
        .sort((a, z) => z.body!.translation().y - a.body!.translation().y)
        .map((c) => c.index);
      return [...order, BRAND_ID];
    },
    release(id) {
      const b = bodyOf(id);
      if (!b || b.bodyType() !== RAPIER.RigidBodyType.Fixed) return;
      const isBrand = id === BRAND_ID;
      if (isBrand) brandFree = true;
      b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      b.setLinearDamping(rnd(0, 0.35)); // a little air resistance, different for each: they never fall in step
      b.setAngularDamping(0.15);
      const push = isBrand ? rnd(1.2, 1.8) : rnd(1.2, 3.2);
      b.setLinvel({ x: away.x * push + rnd(-0.6, 0.6), y: -rnd(isBrand ? 1.5 : 2, isBrand ? 2.5 : 5), z: away.z * push + rnd(-0.6, 0.6) }, true);
      b.setAngvel({ x: rnd(-3.5, 3.5), y: rnd(-1.5, 1.5), z: rnd(-3.5, 3.5) }, true);
    },
    setExit(p) {
      exit = clamp01(p);
    },
    hasValley: !!valley,
    startValley(spots) {
      if (!valley || exiting || !brandCoin.body) return;
      exiting = true;
      brandFree = true;
      valleyOn = true;
      valley.start({
        floorCollider,
        pile: pile.flatMap((c) => (c.body ? [c.body] : [])),
        brandBody: brandCoin.body,
        brandMesh: brand,
        target: target.clone(),
        spots,
        view: { w: view.clientWidth || window.innerWidth, h: view.clientHeight || window.innerHeight },
      });
      acc = 0;
      last = 0;
      stepping = true;
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      valley?.dispose();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", resize);
      progress = null;
      resolveSettled = null;
      geo.dispose();
      floor.geometry.dispose();
      for (const m of new Set<THREE.Material>([floorMat, ...faceMaterials, brandFace, coinEdge, brandEdge])) m.dispose();
      for (const t of textures) t.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      world.free();
    },
  };
}
