/**
 * WebGL particle field that assembles the product image (ParticleStory).
 *
 * Every opaque pixel of the product cutout (sampled on a grid) becomes one particle that carries that pixel's colour.
 * Particles start in a deliberate formation: the pack's own pixel grid folded into a slowly turning disc around the
 * product's position, ringed by evenly spaced ambient particles on counter-rotating orbits. They then fold back to
 * their pixel's position, and once assembled tile into a low-resolution copy of the real package. The caller then
 * cross-fades to the sharp photo over exactly the same box.
 *
 * All motion is computed in the vertex shader from (progress, time), so running the progress backwards replays the
 * sequence in reverse and the CPU does nothing per particle per frame. `swap` changes the product: run the progress back
 * to the disc, fade, swap, fade in, and run it forward again.
 *   0.00–0.14  the formation draws itself from the centre outwards
 *   0.12–0.42  the outer rings close onto the disc and dissolve
 *   0.14–0.64  particles converge, the core of the pack first and its edges last
 *   0.64–0.80  particle layer hands over to the photo (the caller fades the photo in over the same range)
 */

export type ParticleScene = {
  setTarget(p: number): void;
  /** Jump straight to a progress (no easing lag), for callers that drive the progress with their own tweens. */
  setProgress(p: number): void;
  /** Overall opacity of the particle layer, 0–1. */
  setFade(f: number): void;
  /** Rebuild the particles from another cut-out (sampled once, then cached). Resolves when the swap is drawn. */
  swap(src: string): Promise<void>;
  /** Sample cut-outs ahead of time so a later swap is instant. */
  preload(srcs: string[]): void;
  resize(): void;
  destroy(): void;
  /** false when WebGL is unavailable: the caller shows the finished composition instead. */
  ok: boolean;
};

type Options = {
  canvas: HTMLCanvasElement;
  /** Box the product image is laid out in (object-fit: contain). Must not be transformed. */
  productBox: HTMLElement;
  productSrc: string;
  /** Sampling grid width: one particle per opaque grid pixel. */
  gridWidth: number;
  ambient: number;
  reduced: boolean;
  /** Called every rendered frame with the eased progress, to sync DOM (text, product image). */
  onFrame(p: number): void;
};

const VERT = `
attribute vec2 aStart;   // start formation, in disc radii around the product centre
attribute vec2 aTarget;  // position inside the product content box, 0-1 (ambient: unused)
attribute vec3 aColor;
attribute vec4 aRand;    // x delay, y phase, z swirl (signed), w depth
attribute float aKind;   // 1 product pixel, 0 ambient

uniform vec2 uRes;       // css px
uniform vec4 uBox;       // product content box, css px (x, y, w, h)
uniform float uCell;     // css px of one grid pixel inside the box
uniform float uProgress;
uniform float uReveal;
uniform float uTime;
uniform float uDpr;
uniform float uDiscR;    // css px radius of the start disc
uniform float uFade;

varying vec4 vColor;
varying float vSquare;

float easeInOut(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }

void main() {
  float z = aRand.w;
  float t = uTime;
  // a deliberate formation: a slowly turning disc (the pack's own pixels) inside counter-rotating rings
  vec2 centre = uBox.xy + uBox.zw * 0.5;
  float spin = t * 0.09 * (aKind > 0.5 ? 1.0 : sign(aRand.z));
  float ca = cos(spin);
  float sa = sin(spin);
  float rr = length(aStart);
  // the outer rings tighten onto the rim of the disc as the morph begins, then dissolve: once the pack is
  // assembled there is nothing left orbiting it
  float gather = aKind > 0.5 ? 0.0 : smoothstep(0.12, 0.34, uProgress);
  vec2 o = aStart * uDiscR * mix(1.0, 1.0 / max(rr, 1.0), gather);
  vec2 field = centre + vec2(o.x * ca - o.y * sa, o.x * sa + o.y * ca);
  field += (o / max(1.0, length(o))) * sin(t * 0.9 + aRand.y) * 1.6 * z; // breathing

  // the formation draws itself from the centre outwards as the section arrives
  float appear = smoothstep(rr * 0.07, rr * 0.07 + 0.05, uProgress);
  vec2 pos;
  float size;
  float alpha;
  vec3 col = aColor;

  if (aKind > 0.5) {
    vec2 target = uBox.xy + aTarget * uBox.zw;
    float k = clamp((uProgress - 0.14 - aRand.x * 0.28) / 0.22, 0.0, 1.0);
    float e = easeInOut(k);
    vec2 d = target - field;
    float sw = sin(e * 3.14159) * aRand.z * 0.5;
    pos = field + d * e + vec2(-d.y, d.x) * sw;
    // in flight: small round dots; assembled: squares one grid cell wide, so they tile into the image
    size = mix(1.6 + z * 1.4, uCell * 1.18, e);
    vSquare = smoothstep(0.75, 1.0, e);
    // very light pack colours would vanish on the cream page while flying: warm them until they land
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 inFlight = mix(col, vec3(0.62, 0.55, 0.42), smoothstep(0.78, 0.95, lum) * 0.75);
    col = mix(inFlight, col, smoothstep(0.6, 1.0, e));
    alpha = appear * mix(0.7 + 0.3 * z, 1.0, e) * (1.0 - uReveal);
  } else {
    pos = field;
    size = 1.8 + z * 1.4;
    vSquare = 0.0;
    alpha = appear * (0.5 + 0.35 * z) * (1.0 - smoothstep(0.26, 0.42, uProgress));
  }

  vColor = vec4(col, alpha * uFade);
  gl_PointSize = max(1.0, size * uDpr);
  vec2 clip = (pos / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;
varying vec4 vColor;
varying float vSquare;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float roundness = 1.0 - smoothstep(0.32, 0.5, length(c));
  float a = mix(roundness, 1.0, vSquare);
  if (a * vColor.a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}
`;

const BRAND: [number, number, number][] = [
  [19, 64, 45],
  [47, 122, 64],
  [156, 191, 59],
  [230, 172, 22],
  [244, 203, 77],
  [74, 53, 38],
  [196, 128, 62],
];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The bin (0 .. bins-1) of an angle in [-pi, pi]. Clamped at both ends: angles are kept in a Float32Array, and
 * float32 rounding can put one a hair outside [-pi, pi] (fround(-PI) < -PI), which used to yield bin -1 and crash.
 */
export function angleBin(theta: number, bins: number) {
  const k = Math.floor(((theta + Math.PI) / (Math.PI * 2)) * bins);
  return Number.isFinite(k) ? Math.min(bins - 1, Math.max(0, k)) : 0;
}

export const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Sample = { u: Float32Array; v: Float32Array; rgb: Float32Array; gw: number; aspect: number };

async function samplePixels(src: string, gw: number): Promise<Sample | null> {
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    await img.decode();
    const aspect = img.naturalWidth / img.naturalHeight;
    const gh = Math.max(1, Math.round(gw / aspect));
    const cv = document.createElement("canvas");
    cv.width = gw;
    cv.height = gh;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    cx.drawImage(img, 0, 0, gw, gh);
    const data = cx.getImageData(0, 0, gw, gh).data;
    const u: number[] = [];
    const v: number[] = [];
    const rgb: number[] = [];
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const o = (y * gw + x) * 4;
        if (data[o + 3] < 140) continue;
        u.push((x + 0.5) / gw);
        v.push((y + 0.5) / gh);
        rgb.push(data[o] / 255, data[o + 1] / 255, data[o + 2] / 255);
      }
    }
    if (u.length < 100) return null;
    return { u: Float32Array.from(u), v: Float32Array.from(v), rgb: Float32Array.from(rgb), gw, aspect };
  } catch {
    return null;
  }
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
}

export function createParticleScene(o: Options): ParticleScene {
  const dead: ParticleScene = {
    setTarget: () => o.onFrame(1),
    setProgress: () => o.onFrame(1),
    setFade: () => {},
    swap: async () => {},
    preload: () => {},
    resize: () => {},
    destroy: () => {},
    ok: false,
  };
  const gl = o.canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return dead;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return dead;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return dead;
  gl.useProgram(prog);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const U = {
    res: gl.getUniformLocation(prog, "uRes"),
    box: gl.getUniformLocation(prog, "uBox"),
    cell: gl.getUniformLocation(prog, "uCell"),
    progress: gl.getUniformLocation(prog, "uProgress"),
    reveal: gl.getUniformLocation(prog, "uReveal"),
    time: gl.getUniformLocation(prog, "uTime"),
    dpr: gl.getUniformLocation(prog, "uDpr"),
    disc: gl.getUniformLocation(prog, "uDiscR"),
    fade: gl.getUniformLocation(prog, "uFade"),
  };
  // one interleaved buffer: start(2) target(2) color(3) rand(4) kind(1) = 12 floats
  const STRIDE = 12;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const attr = (name: string, size: number, offset: number) => {
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
  };
  attr("aStart", 2, 0);
  attr("aTarget", 2, 2);
  attr("aColor", 3, 4);
  attr("aRand", 4, 7);
  attr("aKind", 1, 11);

  let count = 0;
  let aspect = 0.71;
  let gridW = o.gridWidth;

  const build = (s: Sample | null) => {
    const rand = mulberry32(20261212);
    const nProd = s ? s.u.length : 0;
    const n = nProd + o.ambient;
    const data = new Float32Array(n * STRIDE);
    // ambient particles sit evenly spaced on concentric rings outside the disc
    const RINGS = [1.14, 1.27, 1.42, 1.6, 1.82];
    const ringSum = RINGS.reduce((acc, r) => acc + r, 0);
    const ringOf: number[] = [];
    RINGS.forEach((r, ri) => {
      const k = Math.round((o.ambient * r) / ringSum);
      for (let j = 0; j < k; j++) ringOf.push(ri);
    });
    const ringCount = RINGS.map((_, ri) => ringOf.filter((x) => x === ri).length);
    const ringIndex = RINGS.map(() => 0);
    // Fold the pack into a perfect, evenly dense disc. Each pixel keeps its direction from the pack's centre; its
    // distance becomes its rank among the pixels in that direction (sqrt for equal area). So the disc has no holes
    // whatever the silhouette, and every pixel starts out roughly where it will land.
    const discX = new Float32Array(nProd);
    const discY = new Float32Array(nProd);
    if (s && nProd) {
      let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
      for (let i = 0; i < nProd; i++) {
        u0 = Math.min(u0, s.u[i]);
        u1 = Math.max(u1, s.u[i]);
        v0 = Math.min(v0, s.v[i]);
        v1 = Math.max(v1, s.v[i]);
      }
      const BINS = 144;
      const bins: { i: number; r: number }[][] = Array.from({ length: BINS }, () => []);
      const theta = new Float32Array(nProd);
      for (let i = 0; i < nProd; i++) {
        const a = ((s.u[i] - u0) / Math.max(1e-3, u1 - u0) - 0.5) * 2;
        const b = ((s.v[i] - v0) / Math.max(1e-3, v1 - v0) - 0.5) * 2;
        theta[i] = Math.atan2(b, a);
        bins[angleBin(theta[i], BINS)].push({ i, r: Math.hypot(a, b) });
      }
      for (const list of bins) {
        list.sort((p, q) => p.r - q.r);
        list.forEach((p, k) => {
          const rr = Math.sqrt((k + 0.5) / list.length);
          discX[p.i] = Math.cos(theta[p.i]) * rr;
          discY[p.i] = Math.sin(theta[p.i]) * rr;
        });
      }
    }
    for (let i = 0; i < n; i++) {
      const off = i * STRIDE;
      const isProd = i < nProd;
      if (isProd && s) {
        const u = s.u[i];
        const v = s.v[i];
        data[off] = discX[i];
        data[off + 1] = discY[i];
        data[off + 2] = u;
        data[off + 3] = v;
        data[off + 4] = s.rgb[i * 3];
        data[off + 5] = s.rgb[i * 3 + 1];
        data[off + 6] = s.rgb[i * 3 + 2];
        // the core of the pack settles first, the edges last, with a slight lean to the base
        data[off + 7] = Math.min(1, Math.max(0, 0.62 * Math.hypot(discX[i], discY[i]) + 0.24 * (1 - v) + 0.14 * rand()));
        data[off + 9] = (rand() < 0.5 ? -1 : 1) * (0.06 + rand() * 0.14);
      } else {
        const ri = ringOf[i - nProd] ?? RINGS.length - 1;
        const j = ringIndex[ri]++;
        const ang = (j / Math.max(1, ringCount[ri])) * Math.PI * 2 + ri * 0.37;
        data[off] = Math.cos(ang) * RINGS[ri];
        data[off + 1] = Math.sin(ang) * RINGS[ri];
        const c = BRAND[(ri * 2 + (j % 2)) % BRAND.length];
        data[off + 4] = c[0] / 255;
        data[off + 5] = c[1] / 255;
        data[off + 6] = c[2] / 255;
        data[off + 7] = 0;
        data[off + 9] = ri % 2 ? -1 : 1; // neighbouring rings turn opposite ways
      }
      data[off + 8] = rand() * Math.PI * 2;
      data[off + 10] = 0.35 + rand() * 0.65;
      data[off + 11] = isProd ? 1 : 0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    count = n;
    if (s) {
      aspect = s.aspect;
      gridW = s.gw;
    }
  };
  build(null);

  // geometry
  let W = 0;
  let H = 0;
  let dpr = 1;
  const box = { x: 0, y: 0, w: 0, h: 0 };
  const measure = () => {
    const r = o.canvas.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    o.canvas.width = Math.max(1, Math.round(W * dpr));
    o.canvas.height = Math.max(1, Math.round(H * dpr));
    gl.viewport(0, 0, o.canvas.width, o.canvas.height);
    const b = o.productBox.getBoundingClientRect();
    let cw = b.width;
    let ch = cw / aspect;
    if (ch > b.height) {
      ch = b.height;
      cw = ch * aspect;
    }
    box.x = b.left - r.left + (b.width - cw) / 2;
    box.y = b.top - r.top + (b.height - ch) / 2;
    box.w = cw;
    box.h = ch;
  };

  let cur = 0;
  let target = 0;
  let fade = 1;
  const samples = new Map<string, Promise<Sample | null>>();
  const sample = (src: string) => {
    let pr = samples.get(src);
    if (!pr) {
      pr = samplePixels(src, o.gridWidth);
      samples.set(src, pr);
    }
    return pr;
  };
  let raf = 0;
  let last = 0;
  let visible = false;
  let destroyed = false;

  const draw = (t: number) => {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.res, W, H);
    gl.uniform4f(U.box, box.x, box.y, box.w, box.h);
    gl.uniform1f(U.cell, box.w / gridW);
    gl.uniform1f(U.progress, cur);
    gl.uniform1f(U.reveal, smoothstep(0.64, 0.8, cur));
    gl.uniform1f(U.time, t);
    gl.uniform1f(U.dpr, dpr);
    gl.uniform1f(U.disc, Math.max(box.w, box.h) * 0.56);
    gl.uniform1f(U.fade, fade);
    gl.drawArrays(gl.POINTS, 0, count);
    o.onFrame(cur);
  };

  const frame = (now: number) => {
    raf = 0;
    if (destroyed) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    // cinematic lag behind the scroll position, frame-rate independent
    cur += (target - cur) * (1 - Math.pow(1 - 0.09, dt * 60));
    if (Math.abs(target - cur) < 0.0004) cur = target;
    draw(now / 1000);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (!raf && visible && !document.hidden && !o.reduced) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const resize = () => {
    measure();
    if (o.reduced || !raf) draw(0);
  };

  measure();
  if (o.reduced) cur = target = 1;
  draw(0);

  sample(o.productSrc).then((s) => {
    if (destroyed) return;
    build(s);
    resize();
  });

  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
      else stop();
    },
    { rootMargin: "120px 0px" },
  );
  io.observe(o.canvas);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  const ro = new ResizeObserver(() => resize());
  ro.observe(o.canvas);

  return {
    ok: true,
    setTarget(p) {
      target = Math.min(1, Math.max(0, p));
      if (o.reduced) {
        cur = target;
        draw(0);
      } else start();
    },
    setProgress(p) {
      cur = target = Math.min(1, Math.max(0, p));
      if (!raf) draw(performance.now() / 1000);
      start();
    },
    setFade(f) {
      fade = Math.min(1, Math.max(0, f));
      if (!raf) draw(performance.now() / 1000);
    },
    async swap(src) {
      const s = await sample(src);
      if (destroyed || !s) return;
      build(s);
      measure();
      draw(performance.now() / 1000);
    },
    preload(srcs) {
      srcs.forEach((src) => void sample(src));
    },
    resize,
    destroy() {
      destroyed = true;
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}
