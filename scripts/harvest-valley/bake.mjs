/**
 * Renders the Harvest Valley hero stills with the local GPU: `node scripts/harvest-valley/bake.mjs wide|tall [--draft] [--out dir]`.
 * Offline only; nothing here ships to the browser. Writes one transparent WebP per hill, and prints where the packs stand.
 */
import { readFile, readdir, rm, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import * as CFG from "./config.mjs";

const name = process.argv[2] ?? "wide", draft = process.argv.includes("--draft"), oi = process.argv.indexOf("--out");
const out = oi > 0 ? process.argv[oi + 1] : "public/images/brand/harvest";
const data = "src/components/home/harvest/art"; // where everything stands, read by the component
const root = process.cwd(), cfg = { ...CFG[name] };
cfg.passes = draft ? 72 : 420;
if (draft) { // half size, fewer passes
  cfg.w = Math.round(cfg.w / 2); cfg.h = Math.round(cfg.h / 2); }
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--force_high_performance_gpu"] });
const page = await b.newPage();
page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.text().slice(0, 600)));
await page.route("http://bake.local/**", async (r) => {
  const p = new URL(r.request().url()).pathname;
  if (p === "/") return r.fulfill({ contentType: "text/html", body: `<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/":"/node_modules/three/","@dimforge/rapier3d-compat":"/node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs"}}</script>` });
  try { await r.fulfill({ contentType: "text/javascript", body: await readFile(path.join(root, p)) }); } catch { await r.fulfill({ status: 404 }); }
});
await page.goto("http://bake.local/");
console.time("render");
const res = await page.evaluate(async (c) => (await import("/scripts/harvest-valley/scene.js")).bake(c), cfg);
console.timeEnd("render");
await b.close();
await mkdir(out, { recursive: true }); await mkdir(data, { recursive: true });
const boxes = {};
for (let i = 0; i < res.layers.length; i++) {
  const png = Buffer.from(res.layers[i].split(",")[1], "base64"), id = cfg.hills[i].id;
  // keep only the rows that hold something
  const { data, info } = await sharp(png).extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let top = 0; while (top < info.height && !data.subarray(top * info.width, (top + 1) * info.width).some((v) => v > 4)) top++;
  let bot = info.height; while (bot > top + 1 && !data.subarray((bot - 1) * info.width, bot * info.width).some((v) => v > 4)) bot--;
  const webp = await sharp(png).extract({ left: 0, top, width: info.width, height: bot - top }).webp({ quality: 86, alphaQuality: 92, effort: 6, smartSubsample: true }).toBuffer();
  // images are served as immutable, so a new picture gets a new name
  const file = `${name}-${id}.${createHash("sha256").update(webp).digest("hex").slice(0, 8)}.webp`;
  for (const old of await readdir(out)) if (old.startsWith(`${name}-${id}.`)) await rm(path.join(out, old));
  await writeFile(path.join(out, file), webp);
  boxes[id] = { file, w: info.width, h: bot - top, top: +(top / info.height).toFixed(5), height: +((bot - top) / info.height).toFixed(5), kb: Math.round(webp.length / 1024) };
}
console.log(res.gpu, res.counts, Object.entries(boxes).map(([k, v]) => `${k} ${v.kb}KB`).join(", "));
const r5 = (v) => +v.toFixed(5), [uw, uh] = cfg.unit;
const packs = Object.fromEntries(cfg.packs.map((p) => [p.slug, { cx: r5(p.cx / uw), bottom: r5(1 - p.bottom / uh), width: r5(p.width / uw), hill: p.hill }]));
const layers = Object.fromEntries(Object.entries(boxes).map(([k, v]) => [k, { file: v.file, w: v.w, h: v.h, top: v.top, height: v.height }]));
await writeFile(path.join(data, `${name}.json`), JSON.stringify({ ratio: r5(uw / uh), layers, packs }, null, 2) + "\n");
