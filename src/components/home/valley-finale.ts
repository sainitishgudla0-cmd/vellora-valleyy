/**
 * The preloader's finale (ADR 0030): after the coin pile has settled and the VV coin has presented itself, the pile is
 * found standing on a granite slab in a grass field, the VV coin is tossed up and falls back onto the pile, the impact
 * bursts the pile across the stone (real rigid-body physics: the coins hit each other, the stone and the packs), and the
 * camera travels to the exact framing of the homepage hero, whose own scene (headline, plate, packs) then dissolves in.
 *
 * The five packs on the stone are the hero's own: the same cut-out photographs, measured where the hero shows them, so
 * at the end of the camera move each 3D pack covers its hero pack and the hand-over has nothing to jump.
 *
 * Built once while the loading count runs (geometry, procedural materials, shaders compiled, textures uploaded) and
 * kept hidden until `start`; nothing here changes the drop or the pile before it. Everything is procedural (no texture
 * or model downloads): the stone's granite, cracks and weathering and the ground are computed per pixel in world space,
 * the grass is instanced 3D geometry swaying in the wind.
 *
 * `three` and Rapier are passed in by coin-scene (the only module that imports them), so they stay in the on-demand
 * chunk.
 */
type Three = typeof import("three");
type Rapier = typeof import("@dimforge/rapier3d-compat").default;
type Vector3 = import("three").Vector3;
type Object3D = import("three").Object3D;
type Material = import("three").Material;
type RigidBody = import("@dimforge/rapier3d-compat").RigidBody;
type Collider = import("@dimforge/rapier3d-compat").Collider;

/** where the hero shows a pack (viewport px; the unrotated box) and its rotation (deg, CSS: clockwise) */
export type HeroPackSpot = { slug: string; left: number; top: number; width: number; height: number; rotate: number };

export type ValleyContext = {
  THREE: Three;
  RAPIER: Rapier;
  renderer: import("three").WebGLRenderer;
  scene: import("three").Scene;
  camera: import("three").PerspectiveCamera;
  pmrem: import("three").PMREMGenerator;
  key: import("three").DirectionalLight;
  fill: import("three").HemisphereLight;
  floor: import("three").Mesh;
  floorMat: import("three").ShadowMaterial;
  world: import("@dimforge/rapier3d-compat").World;
  mobile: boolean;
  /** the coins' materials: they stay clear of the haze */
  coinMaterials: Material[];
  /** the hero's pack photographs, by slug */
  packImages: Map<string, HTMLImageElement>;
};

export type ValleyStart = {
  floorCollider: Collider;
  pile: RigidBody[];
  brandBody: RigidBody;
  brandMesh: Object3D;
  /** where the camera is looking now */
  target: Vector3;
  spots: HeroPackSpot[];
  view: { w: number; h: number };
};

export type ValleyFinale = {
  /** everything the finale adds to the scene (hidden until `start`) */
  root: Object3D;
  start(s: ValleyStart): void;
  /** per frame, before rendering: drives the haze, the VV coin, the burst and the camera */
  update(now: number): void;
  dispose(): void;
};

/** finale clock (s from `start`); IntroCards schedules the hand-over on the same clock */
export const VALLEY = {
  /** the haze has cleared: the valley is fully there */
  clear: 0.9,
  /** the VV coin is let go (after its toss) */
  drop: 0.72,
  /** the camera starts its move to the hero framing */
  travel: 1.35,
  /** and arrives */
  arrive: 2.95,
};

const GROUND_Y = -6.2;
/** the hero's pouch height in world units (a coin's radius is 1): a ~22 cm pouch beside ~3 cm coins */
const PACK_H = 14;
/** the stone: an irregular slab round this centre, the pile standing on its flat front part */
const SLAB = { x: 0, z: -9, a: 36, b: 21 };
const BOXES = new Set(["dates-chocolate", "safawi-dates"]);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** seeded value noise (CPU side: the slab's shape) */
function valueNoise(seed: number) {
  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  };
  return (x: number, y: number, oct = 4) => {
    let s = 0;
    let amp = 0.5;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      s += amp * noise(x, y);
      norm += amp;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 5.3;
      amp *= 0.5;
    }
    return s / norm; // 0..1
  };
}

/** GPU side: 3D value noise and fbm in world space (resolution independent: crisp up close, calm far away) */
const NOISE_GLSL = /* glsl */ `
float vvHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vvNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vvHash(i), vvHash(i + vec3(1,0,0)), f.x), mix(vvHash(i + vec3(0,1,0)), vvHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vvHash(i + vec3(0,0,1)), vvHash(i + vec3(1,0,1)), f.x), mix(vvHash(i + vec3(0,1,1)), vvHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float vvFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < VV_OCT; i++) { s += a * vvNoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
vec3 vvPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = dFdx(surf_pos.xyz); vec3 vSigmaY = dFdy(surf_pos.xyz); vec3 vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`;

export function prepareValley(ctx: ValleyContext): ValleyFinale {
  const { THREE, RAPIER, scene, camera, key, fill, world, mobile } = ctx;
  const disposables: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const root = new THREE.Group();
  root.name = "valley";
  root.visible = false;
  scene.add(root);

  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const OCT = mobile ? 3 : 5;
  const time = { value: 0 };

  // haze: present from the start but empty (density 0 changes nothing in the pile's scene); the coins never take it
  const CREAM = new THREE.Color("#f5efe4");
  const HAZE = new THREE.Color("#ecd8b6");
  const fog = new THREE.FogExp2(CREAM.clone(), 0);
  scene.fog = fog;
  for (const m of ctx.coinMaterials) (m as Material & { fog?: boolean }).fog = false;
  ctx.floorMat.fog = false;

  // ---- the stone -------------------------------------------------------------------------------------------------
  let stoneGeo!: import("three").BufferGeometry;
  const n2 = valueNoise(Math.random() * 100);
  const phases = Array.from({ length: 5 }, () => rnd(0, Math.PI * 2));
  const outline = (th: number) =>
    1 + 0.1 * Math.sin(2 * th + phases[0]) + 0.07 * Math.sin(5 * th + phases[1]) + 0.04 * Math.sin(9 * th + phases[2]) + 0.02 * Math.sin(17 * th + phases[3]) + 0.01 * Math.sin(31 * th + phases[4]);
  /** the slab's top: a low dome with broad undulations, dead flat round the pile (where the coins already lie) */
  const topAt = (x: number, z: number) => {
    const flat = smooth(4.5, 11, Math.hypot(x, z));
    const ex = (x - SLAB.x) / SLAB.a;
    const ez = (z - SLAB.z) / SLAB.b;
    const s = Math.min(1, Math.hypot(ex, ez));
    return flat * (0.9 * (1 - s * s) + 1.1 * (n2(x * 0.05, z * 0.05, 4) - 0.5) + 0.18 * (n2(x * 0.28 + 9, z * 0.28, 3) - 0.5));
  };
  {
    const SEG = mobile ? 150 : 230;
    const rings: number[] = [];
    for (let i = 0; i <= 36; i++) rings.push((i / 36) * 0.86);
    for (let i = 1; i <= 12; i++) rings.push(0.86 + (i / 12) * 0.14);
    for (let i = 1; i <= 9; i++) rings.push(1 + (i / 9) * 0.13);
    const pos = new Float32Array(rings.length * SEG * 3);
    let k = 0;
    for (const s of rings) {
      for (let j = 0; j < SEG; j++) {
        const th = (j / SEG) * Math.PI * 2;
        const o = outline(th);
        let r = Math.min(s, 1) * o;
        let y: number;
        const bx = SLAB.x + SLAB.a * Math.min(s, 1) * o * Math.cos(th);
        const bz = SLAB.z + SLAB.b * Math.min(s, 1) * o * Math.sin(th);
        const top = topAt(bx, bz);
        if (s <= 0.86) y = top;
        else if (s <= 1) y = top - (1.1 + 1.2 * n2(th * 3, 7, 2)) * Math.pow((s - 0.86) / 0.14, 2);
        else {
          // the slab's weathered side, down into the ground, bulging and rough
          const u = (s - 1) / 0.13;
          const jag = (n2(th * 9, u * 3 + 40, 3) - 0.5) * 0.09;
          r = o * (1 + u * 0.05 + jag * (1 - u * 0.4));
          y = lerp(top - (1.1 + 1.2 * n2(th * 3, 7, 2)), GROUND_Y - 0.6, smooth(0, 1, u)) + (n2(th * 14, u * 5, 2) - 0.5) * 0.7 * Math.sin(u * Math.PI);
        }
        pos[k++] = SLAB.x + SLAB.a * r * Math.cos(th);
        pos[k++] = y;
        pos[k++] = SLAB.z + SLAB.b * r * Math.sin(th);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < SEG; j++) {
        const a = i * SEG + j;
        const b = i * SEG + ((j + 1) % SEG);
        const c = (i + 1) * SEG + j;
        const d = (i + 1) * SEG + ((j + 1) % SEG);
        idx.push(a, b, c, b, d, c); // counter-clockwise seen from above: the top faces up
      }
    }
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = own(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.86, metalness: 0 }));
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uBump = { value: 0.035 };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n#define VV_OCT ${OCT}\nvarying vec3 vWPos;\nuniform float uBump;\n${NOISE_GLSL}`)
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          vec3 p = vWPos;
          float big = vvFbm(p * 0.06);
          float grain = vvNoise(p * 2.2) * 0.6 + vvNoise(p * 5.3) * 0.4;
          float sp = vvNoise(p * 7.1);
          float sl = vvNoise(p * 6.3 + 11.0);
          vec3 q = p * 0.085 + vec3(vvFbm(p * 0.05) * 2.2);
          float rid = 1.0 - abs(vvNoise(q) * 2.0 - 1.0);
          float rid2 = 1.0 - abs(vvNoise(p * 0.33 + vec3(big * 3.0)) * 2.0 - 1.0);
          float cr = max(smoothstep(0.972, 0.997, rid) * (0.5 + 0.5 * vvNoise(p * 0.7)), smoothstep(0.985, 0.999, rid2) * 0.45);
          vec3 base = mix(vec3(0.19, 0.175, 0.15), vec3(0.35, 0.325, 0.285), smoothstep(0.25, 0.75, big));
          base *= 0.86 + 0.28 * grain;
          base = mix(base, vec3(0.06, 0.055, 0.05), smoothstep(0.8, 0.86, sp) * 0.45);
          base = mix(base, vec3(0.5, 0.47, 0.42), smoothstep(0.88, 0.94, sl) * 0.3);
          float lichen = smoothstep(0.6, 0.8, vvFbm(p * 0.11 + 4.0));
          base = mix(base, vec3(0.33, 0.31, 0.22), lichen * 0.18 * (0.6 + 0.4 * grain));
          base *= mix(0.6, 1.0, smoothstep(${(GROUND_Y + 0.2).toFixed(2)}, ${(GROUND_Y + 3).toFixed(2)}, p.y));
          base *= 1.0 - cr * 0.45;
          diffuseColor.rgb *= base;
          float vvH = grain * 0.35 + big * 0.5 - cr * 1.0 - smoothstep(0.8, 0.86, sp) * 0.1;
          `,
        )
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * (0.88 + 0.16 * grain) - cr * 0.08;")
        .replace(
          "#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\nvec2 vvD = vec2(dFdx(vvH), dFdy(vvH)) * uBump * clamp(40.0 / length(vViewPosition), 0.2, 1.0);\nnormal = vvPerturb(-vViewPosition, normal, vvD, faceDirection);",
        );
    };
    const stone = new THREE.Mesh(geo, mat);
    stone.castShadow = true;
    stone.receiveShadow = true;
    stone.name = "stone";
    root.add(stone);
    stoneGeo = geo; // (the collider is made from the same surface at `start`)
  }

  // ---- the ground and the grass --------------------------------------------------------------------------------
  {
    const geo = own(new THREE.PlaneGeometry(2400, 2400, 1, 1));
    geo.rotateX(-Math.PI / 2);
    const mat = own(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, metalness: 0 }));
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n#define VV_OCT ${Math.min(OCT, 4)}\nvarying vec3 vWPos;\n${NOISE_GLSL}`)
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          vec3 p = vec3(vWPos.x, 0.0, vWPos.z);
          float patchy = vvFbm(p * 0.035);
          float fine = vvNoise(p * 1.7) * 0.5 + vvNoise(p * 4.1) * 0.5;
          vec3 green = vec3(0.16, 0.19, 0.05);
          vec3 straw = vec3(0.42, 0.33, 0.13);
          vec3 soil = vec3(0.17, 0.11, 0.05);
          vec3 c = mix(green, straw, smoothstep(0.35, 0.7, patchy));
          c = mix(c, soil, smoothstep(0.72, 0.9, vvNoise(p * 0.21)) * 0.5);
          c *= 0.75 + 0.45 * fine;
          diffuseColor.rgb *= c;
          `,
        );
    };
    const ground = new THREE.Mesh(geo, mat);
    ground.position.y = GROUND_Y;
    ground.receiveShadow = true;
    ground.name = "ground";
    root.add(ground);
  }
  {
    // one tuft = five curved blades (unit height, swaying more towards the tip)
    const BL = 5;
    const SEGS = 4;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    for (let b = 0; b < BL; b++) {
      const yaw = (b / BL) * Math.PI * 2 + rnd(-0.4, 0.4);
      const off = rnd(0, 0.07);
      const lean = rnd(0.06, 0.22);
      const w = rnd(0.035, 0.06);
      const height = rnd(0.7, 1);
      const cx = Math.cos(yaw);
      const sz = Math.sin(yaw);
      const base = pos.length / 3;
      for (let s = 0; s <= SEGS; s++) {
        const t = s / SEGS;
        const half = (w * Math.pow(1 - t, 0.8)) / 2;
        const fwd = off + lean * t * t;
        const y = t * height;
        // across the blade: perpendicular to its lean
        for (const side of [-1, 1]) {
          pos.push(cx * fwd - sz * half * side, y, sz * fwd + cx * half * side);
          const g = 0.45 + 0.55 * t;
          col.push(g, g, g);
        }
      }
      for (let s = 0; s < SEGS; s++) {
        const a = base + s * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = own(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 }));
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        float vvT = position.y;
        #ifdef USE_INSTANCING
        vec2 vvIp = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
        vec2 vvIp = vec2(0.0);
        #endif
        float vvW = sin(uTime * 1.3 + vvIp.x * 0.12 + vvIp.y * 0.09) * 0.6 + sin(uTime * 2.7 + vvIp.x * 0.31) * 0.25;
        transformed.x += vvW * 0.16 * vvT * vvT;
        transformed.z += vvW * 0.06 * vvT * vvT;`,
      );
    };
    const COUNT = mobile ? 4500 : 13000;
    const grass = new THREE.InstancedMesh(geo, mat, COUNT);
    grass.name = "grass";
    grass.receiveShadow = true;
    grass.castShadow = false;
    grass.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    const palette = ["#8f8f3c", "#a9a24c", "#bfae62", "#c9b56d", "#7b8733", "#9aa844", "#b39a52"].map((h) => new THREE.Color(h));
    let n = 0;
    let guard = 0;
    while (n < COUNT && guard++ < COUNT * 20) {
      const x = rnd(-95, 95);
      const z = rnd(-140, 40);
      const th = Math.atan2((z - SLAB.z) / SLAB.b, (x - SLAB.x) / SLAB.a);
      const sNorm = Math.hypot((x - SLAB.x) / SLAB.a, (z - SLAB.z) / SLAB.b) / outline(th);
      if (sNorm < 0.99) continue;
      const near = sNorm < 1.5;
      if (!near && Math.random() > 0.5) continue;
      const tall = Math.random() < 0.05;
      const h = tall ? rnd(8, 13) : near ? rnd(3, 7.5) : rnd(1.6, 4.6);
      const wd = rnd(0.8, 1.3);
      p.set(x, GROUND_Y - 0.05, z);
      e.set(rnd(-0.12, 0.12), rnd(0, Math.PI * 2), rnd(-0.12, 0.12));
      q.setFromEuler(e);
      s.set(h * wd, h, h * wd);
      m.compose(p, q, s);
      grass.setMatrixAt(n, m);
      c.copy(palette[(Math.random() * palette.length) | 0]).multiplyScalar(rnd(0.8, 1.1));
      grass.setColorAt(n, c);
      n++;
    }
    grass.count = n;
    root.add(grass);
  }

  // ---- the sky (the hero's warm haze, nothing more: no sun, no other landscape) --------------------------------
  const skyUniforms = {
    uTop: { value: new THREE.Color("#e3d1b6") },
    uHor: { value: HAZE.clone() },
    uCream: { value: CREAM.clone() },
    uMix: { value: 0 },
    uOpacity: { value: 0 },
  };
  const skyMat = own(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `varying vec3 vDir; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: /* glsl */ `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uCream; uniform float uMix; uniform float uOpacity; varying vec3 vDir;
        void main() { float h = normalize(vDir).y; vec3 sky = mix(uHor, uTop, smoothstep(0.0, 0.5, h)); gl_FragColor = vec4(mix(uCream, sky, uMix), uOpacity);
        #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
  );
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(900, 32, 16)), skyMat);
  sky.name = "sky";
  root.add(sky);

  // outdoor reflections for the coins and packs (made from the same sky over a grassy ground)
  let outdoorEnv: import("three").Texture | null = null;
  {
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 16),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: "#f0dcbc", toneMapped: false, fog: false }),
    );
    const envGround = new THREE.Mesh(new THREE.CircleGeometry(49, 32), new THREE.MeshBasicMaterial({ color: "#6c6a32", toneMapped: false }));
    envGround.rotation.x = -Math.PI / 2;
    envGround.position.y = -4;
    const sun = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.2, 4) }));
    sun.position.set(28, 24, 26);
    envScene.add(envSky, envGround, sun);
    outdoorEnv = ctx.pmrem.fromScene(envScene, 0.03).texture;
    envScene.traverse((o) => {
      const mm = o as import("three").Mesh;
      mm.geometry?.dispose();
      (mm.material as Material | undefined)?.dispose?.();
    });
  }

  // ---- the packs (the hero's cut-out photographs on pouch- and box-shaped bodies) ------------------------------
  const unitPack = (bulge: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 18, 26);
    const a = g.attributes.position as import("three").BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i) + 0.5;
      const v = a.getY(i) + 0.5;
      a.setZ(i, 0.5 * Math.pow(Math.sin(Math.PI * u), bulge) * Math.pow(Math.sin(Math.PI * v), 0.32));
    }
    g.computeVertexNormals();
    return own(g);
  };
  const pouchGeo = unitPack(0.55);
  const boxGeo = unitPack(0.12);
  const aoTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const g = cv.getContext("2d")!;
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(20,14,8,0.85)");
    gr.addColorStop(0.5, "rgba(20,14,8,0.4)");
    gr.addColorStop(1, "rgba(20,14,8,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const t = own(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const aoGeo = own(new THREE.PlaneGeometry(1, 1));
  aoGeo.rotateX(-Math.PI / 2);
  type Pack = { slug: string; group: import("three").Group; box: boolean };
  const packs: Pack[] = [];
  const aniso = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  for (const [slug, img] of ctx.packImages) {
    const box = BOXES.has(slug);
    const tex = own(new THREE.Texture(img));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    const front = own(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.8, roughness: box ? 0.62 : 0.42, metalness: 0, envMapIntensity: 0.7 }));
    const back = own(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.8, roughness: 0.6, metalness: 0, color: "#8a8478", side: THREE.BackSide }));
    const group = new THREE.Group();
    group.name = `pack:${slug}`;
    const geo = box ? boxGeo : pouchGeo;
    const f = new THREE.Mesh(geo, front);
    const b = new THREE.Mesh(geo, back);
    b.scale.z = -1;
    for (const x of [f, b]) {
      x.castShadow = true;
      x.receiveShadow = true;
    }
    group.add(f, b);
    const ao = new THREE.Mesh(aoGeo, own(new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: 0.75 })));
    ao.name = "contact";
    group.userData.ao = ao;
    root.add(group, ao);
    packs.push({ slug, group, box });
  }

  /**
   * First the sky fades in over the cream table (in the table's own cream), then the valley appears inside a haze of
   * exactly that cream (so nothing can be seen to switch on), and the haze clears.
   */
  const SKY_IN = 0.25;
  const showValley = (v: boolean) => {
    for (const o of root.children) if (o !== sky) o.visible = v && !o.userData.unused;
  };

  // ---- the run ---------------------------------------------------------------------------------------------------
  let t0 = 0;
  let started = false;
  let burst = false;
  let pile: RigidBody[] = [];
  let brand: RigidBody | null = null;
  let pileTop = 0;
  const brandFrom = new THREE.Vector3();
  const brandRot = new THREE.Quaternion();
  const flip = new THREE.Quaternion();
  const tmpQ = new THREE.Quaternion();
  const k0 = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  const k1 = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  const k2 = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  const lightFrom = new THREE.Vector3();
  const lightTo = new THREE.Vector3();
  const tgt = new THREE.Vector3();

  /**
   * The hero's framing: a camera looking slightly down at the stone, placed so each pack photograph lands exactly on
   * the hero's pack (same screen box), at a scale where a pouch is PACK_H tall. Returns the camera and the packs' feet.
   */
  const solve = (spots: HeroPackSpot[], view: { w: number; h: number }) => {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const aspect = view.w / view.h;
    const e = THREE.MathUtils.degToRad(mobile ? -10 : -5);
    const f = new THREE.Vector3(0, -Math.sin(e), -Math.cos(e));
    const u = new THREE.Vector3(0, Math.cos(e), -Math.sin(e));
    const r = new THREE.Vector3(1, 0, 0);
    const ray = (sx: number, sy: number) => {
      const nx = (sx / view.w) * 2 - 1;
      const ny = 1 - (sy / view.h) * 2;
      return new THREE.Vector3().addScaledVector(r, nx * tan * aspect).addScaledVector(u, ny * tan).add(f);
    };
    const anchor = spots.find((s) => s.slug === "premium-cashews") ?? spots.reduce((a, b) => (b.height > a.height ? b : a));
    const d = (PACK_H * view.h) / (anchor.height * 2 * tan);
    const dirA = ray(anchor.left + anchor.width / 2, anchor.top + anchor.height);
    const Q = new THREE.Vector3(0, 0, -8);
    const C = Q.clone().addScaledVector(dirA, -d);
    const placed = spots.flatMap((sp) => {
      const dir = ray(sp.left + sp.width / 2, sp.top + sp.height);
      if (dir.y >= -1e-4) return [];
      let s = -C.y / dir.y;
      const P = C.clone().addScaledVector(dir, s);
      for (let i = 0; i < 6; i++) {
        s = (topAt(P.x, P.z) - C.y) / dir.y;
        P.copy(C).addScaledVector(dir, s);
      }
      const wpp = (2 * s * tan) / view.h;
      return [{ sp, P, w: sp.width * wpp, h: sp.height * wpp }];
    });
    return { C, target: C.clone().addScaledVector(f, d), placed };
  };

  const finale: ValleyFinale = {
    root,
    start(s) {
      started = true;
      t0 = performance.now();
      root.visible = true;
      showValley(false);

      // the camera's range grows with the scene
      camera.near = 0.5;
      camera.far = 2200;
      camera.updateProjectionMatrix();

      // the stone and the field take the place of the table
      world.removeCollider(s.floorCollider, false);
      const pa = stoneGeo.attributes.position.array as Float32Array;
      const ia = stoneGeo.index!.array;
      world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(pa), new Uint32Array(ia)).setFriction(0.85).setRestitution(0.18));
      world.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(0, GROUND_Y - 1, 0).setFriction(0.9).setRestitution(0.1));

      // the hero's framing, and the packs where the hero shows them
      const { C, target, placed } = solve(s.spots, s.view);
      k2.pos.copy(C);
      k2.target.copy(target);
      for (const { sp, P, w, h } of placed) {
        const pack = packs.find((p) => p.slug === sp.slug);
        if (!pack) continue;
        const depth = pack.box ? w * 0.55 : w * 0.22;
        const y = P.y;
        const yaw = Math.atan2(C.x - P.x, C.z - P.z);
        const roll = -THREE.MathUtils.degToRad(sp.rotate);
        pack.group.position.set(P.x, y + h / 2, P.z);
        pack.group.rotation.set(0, yaw, roll);
        pack.group.scale.set(w, h, depth);
        const ao = pack.group.userData.ao as Object3D;
        ao.position.set(P.x, y + 0.04, P.z);
        ao.rotation.y = yaw;
        ao.scale.set(w * 1.35, 1, depth * 2.2 + w * 0.25);
        // the pack as a solid for the coins
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(P.x, y + h / 2, P.z)
            .setRotation(tmpQ.setFromEuler(pack.group.rotation)),
        );
        world.createCollider(RAPIER.ColliderDesc.cuboid((w * 0.86) / 2, (h * 0.96) / 2, depth / 2).setFriction(0.6).setRestitution(0.2), body);
      }
      // packs the hero does not show (none, normally) stay out of sight
      for (const p of packs) if (!placed.some((x) => x.sp.slug === p.slug)) p.group.userData.unused = (p.group.userData.ao as Object3D).userData.unused = true;

      // the camera: from where it is, back over the pile to see the stone and the packs, then on to the hero framing
      k0.pos.copy(camera.position);
      k0.target.copy(s.target);
      k1.target.set(0, 1.4, -3);
      const dist1 = mobile ? 72 : 47;
      const el1 = THREE.MathUtils.degToRad(25);
      const az1 = THREE.MathUtils.degToRad(5);
      k1.pos.set(k1.target.x + dist1 * Math.cos(el1) * Math.sin(az1), k1.target.y + dist1 * Math.sin(el1), k1.target.z + dist1 * Math.cos(el1) * Math.cos(az1));

      // golden late-afternoon light from the front right (the hero's packs cast their shadows to the left)
      lightFrom.copy(key.position);
      lightTo.set(46, 58, 40);
      key.target.position.set(0, 0, -6);
      Object.assign(key.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 220 });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.bias = -0.0006;
      key.color.set("#ffe7c4");
      fill.color.set("#fff1d9");
      fill.groundColor.set("#6d6a34");
      if (outdoorEnv) scene.environment = outdoorEnv;

      // the pile and the VV coin
      pile = s.pile;
      brand = s.brandBody;
      pileTop = Math.max(0, ...pile.map((b) => b.translation().y));
      brandFrom.copy(s.brandMesh.position);
      brandRot.copy(s.brandMesh.quaternion);
      brand.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      brand.setTranslation(brandFrom, true);
      brand.setRotation(brandRot, true);
    },
    update(now) {
      if (!started) return;
      const t = (now - t0) / 1000;
      time.value = t;

      // the haze clears: the cream table becomes the valley
      const c = easeOut(clamp01((t - SKY_IN) / VALLEY.clear));
      fog.density = lerp(0.5, 0.0024, c);
      showValley(t >= SKY_IN);
      fog.color.copy(CREAM).lerp(HAZE, c);
      skyUniforms.uMix.value = c;
      skyUniforms.uOpacity.value = clamp01(t / SKY_IN);
      ctx.floorMat.opacity = 0.2 * (1 - clamp01(t / 0.35));
      ctx.floor.visible = t < 0.4;
      key.position.lerpVectors(lightFrom, lightTo, easeInOut(clamp01((t - SKY_IN) / VALLEY.clear)));
      key.intensity = lerp(2.6, 3.1, c);
      fill.intensity = lerp(0.55, 0.75, c);
      scene.environmentIntensity = lerp(0.55, 0.65, c);

      // the VV coin: tossed up, turning end over end, then let go above the pile
      if (brand && t < VALLEY.drop) {
        const k = t / VALLEY.drop;
        tgt.copy(brandFrom);
        tgt.y += 4.6 * easeOut(Math.min(1, k * 1.25));
        flip.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 2 * easeInOut(k));
        tmpQ.copy(flip).multiply(brandRot);
        brand.setNextKinematicTranslation(tgt);
        brand.setNextKinematicRotation(tmpQ);
      } else if (brand && brand.bodyType() === RAPIER.RigidBodyType.KinematicPositionBased) {
        brand.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        brand.setLinvel({ x: 0, y: -13, z: 0 }, true);
        brand.setAngvel({ x: rnd(-1, 1), y: rnd(-0.5, 0.5), z: rnd(-1, 1) }, true);
        brand.setAngularDamping(0.6);
      }

      // the impact bursts the pile: every coin flies out from the point of impact, the top ones furthest
      if (brand && !burst && t > VALLEY.drop && (brand.translation().y < pileTop + 0.55 || t > VALLEY.drop + 0.6)) {
        burst = true;
        const hit = brand.translation();
        for (const b of pile) {
          const p = b.translation();
          let dx = p.x - hit.x + rnd(-0.6, 0.6);
          let dz = p.z - hit.z + rnd(-0.6, 0.6);
          // a good share of the coins head back towards the packs
          if (Math.random() < 0.4) dz -= rnd(1, 2.5);
          const len = Math.hypot(dx, dz) || 1;
          dx /= len;
          dz /= len;
          const lift = 0.6 + clamp01(p.y / Math.max(0.5, pileTop));
          const sp = rnd(5, 12.5) * lift;
          b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
          b.wakeUp();
          b.setLinvel({ x: dx * sp, y: rnd(6, 11) * lift, z: dz * sp }, true);
          b.setAngvel({ x: rnd(-14, 14), y: rnd(-6, 6), z: rnd(-14, 14) }, true);
          b.setLinearDamping(0.05);
          b.setAngularDamping(0.25);
        }
        const v = brand.linvel();
        brand.setLinvel({ x: v.x * 0.3, y: Math.abs(v.y) * 0.18, z: v.z * 0.3 }, true);
      }

      // the camera
      if (t < VALLEY.travel) {
        const k = easeInOut(clamp01(t / 1.05));
        camera.position.lerpVectors(k0.pos, k1.pos, k);
        tgt.lerpVectors(k0.target, k1.target, k);
        // a slow drift while the coins fly
        camera.position.x += Math.sin(t * 0.9) * 0.4 * k;
      } else {
        const k = easeInOut(clamp01((t - VALLEY.travel) / (VALLEY.arrive - VALLEY.travel)));
        camera.position.lerpVectors(k1.pos, k2.pos, k);
        camera.position.x += Math.sin(VALLEY.travel * 0.9) * 0.4 * (1 - k);
        // a gentle rise through the middle of the move
        camera.position.y += Math.sin(Math.PI * k) * 6;
        tgt.lerpVectors(k1.target, k2.target, k);
      }
      camera.lookAt(tgt);
    },
    dispose() {
      if (scene.fog === fog) scene.fog = null;
      outdoorEnv?.dispose();
      for (const d of disposables) d.dispose();
      root.removeFromParent();
    },
  };
  return finale;
}
