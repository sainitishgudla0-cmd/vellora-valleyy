# ADR 0028: 3D physics preloader (Three.js + Rapier) and `wasm-unsafe-eval`

- Status: accepted, owner-approved 2026-12-14
- Context: the owner asked for a homepage preloader with real 3D coins falling under rigid-body physics: Three.js, Rapier, collisions, stacking and shadows. The last coin carries the official VV mark.

## Decision
- **Rendering:**
  - Three.js 0.187 (`three`, exact pin).
  - Regular coins are one `InstancedMesh`. Each is a cylinder with thickness and a reeded metal edge; the printed faces are canvas textures with emboss and metal/roughness maps.
  - The brand coin is its own mesh and uses `/images/brand/mark-cream.png`. Regular coins use `mark-forest.png`. Neither mark is redrawn.
  - Lighting: a key light with PCF soft shadows, a generated `RoomEnvironment`, and a floor that only receives shadows.
- **Physics:**
  - Rapier 0.21 (`@dimforge/rapier3d-compat`, exact pin).
  - Coins are dynamic rounded cylinders with CCD, friction, restitution and sleeping.
  - Bodies are created when they drop. Stepping stops for good once the pile settles, with a hard time limit.
- **Loading:**
  - Everything lives in `src/components/home/coin-scene.ts` and is reached only through `import("./coin-scene")` from `IntroCards.tsx`, so it is never in the main bundle.
  - It downloads only when the intro plays: the first homepage load of a session, with WebGL, without reduced motion, and without data-saver or a 2G/3G connection.
- **Never a blocker:**
  - The scene must be ready within 4 s (`LOAD_LIMIT`), and a running intro ends within 9 s of visible time (`RUN_LIMIT`).
  - If the engine fails or the WebGL context is lost, the page is handed over at once and the cause is logged as a console warning.
  - The layout's 5 s `intro-bail` still applies.
- **CSP:** production `script-src` gains `'wasm-unsafe-eval'`. Without it, the browser refuses to compile Rapier's WebAssembly and the preloader always falls back.
  - It permits WebAssembly compilation only. JavaScript `'unsafe-eval'` stays dev-only; `tests/unit/security-headers.test.ts` enforces both.
  - The owner chose this over switching to a pure-JS physics engine.

## Consequences
- **First-visit cost:** the engine chunk is about 4.8 MB raw, 1.74 MB gzip, 1.28 MB brotli. About 1.1 MB brotli of that is Rapier's WebAssembly, embedded as base64; Three.js is about 0.14 MB brotli. Repeat visits and other pages download none of it.
- **Removed:** the hero's warm sun is part of the photograph (`valley-rock.webp`), not a separate element, so removing it needs an edited image, not code.
- **Rollback:** the byte copies in `.git/checkpoints/pre-3d-preloader-2026-12-14/` (with `SHA256SUMS`) restore every changed file. Delete `coin-scene.ts`, `tests/unit/coin-intro.test.ts` and this ADR, then run `npm install` so `node_modules` matches the restored lock file.

## Amendment, 2026-12-14: cascade exit, replay on every load, no sun
Owner request "final 3D preloader refinement". It replaces parts of the Decision above:
- **Exit:** there is no ripple, ring, clip-path, flash or particle effect.
  - The pile settles and the VV coin is presented, with a slight camera push-in.
  - Every coin is released back to physics, top first, staggered about 30 ms apart, with the VV coin last. The floor is removed, so they fall down and away out of view.
  - The overlay fades and the hero's own entrance plays underneath. GSAP coordinates the timing; Rapier moves the coins.
- **Replay:** the intro plays on every fresh load of the homepage, refreshes included.
  - `src/components/home/intro.ts` keeps only a per-document flag. No sessionStorage, localStorage or cookies are used; `tests/unit/home-intro.test.ts` enforces this. The `.intro-seen` class is gone.
  - Repeat loads take the engine chunk from the browser cache: transfer size 0 when measured on a production build.
- **Network gate:** only data-saver and slow-2g/2g skip the intro; 3G plays it. The engine import starts when the page module loads, not after hydration. The 4 s `LOAD_LIMIT`, the 9 s visible-time `RUN_LIMIT` and the 5 s `intro-bail` all still apply.
- **Sun:** this replaces the "Removed" consequence above.
  - The photograph is unchanged. `ValleyPlate.tsx` paints a masked sky gradient (`data-plate-sky`) over the sun disc and its glow. The colours were sampled from the photograph's own sky away from the sun.
  - Grass, products, landscape and typography are untouched.
- **Rollback of this amendment:** copy the 14 files in `.git/checkpoints/pre-cascade-preloader-2026-12-14/` back in place and check them against `SHA256SUMS` (ref `refs/checkpoints/pre-cascade-preloader-2026-12-14`). No packages changed, so no `npm install` is needed.
