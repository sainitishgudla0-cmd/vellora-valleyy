# ADR 0030: Valley finale for the coin preloader

- Status: accepted, built for owner review 2026-12-14
- Context:
  - The owner asked for a post-loading sequence between the existing coin loader and the existing hero. The VV coin's impact bursts the coin pile across a stone slab in a grass field with the products on it, and a camera move leads into the hero.
  - The loader and the hero must stay as they are.
  - The owner's choices: keep the current coin counts (16+VV desktop, 10+VV mobile), procedural materials with no downloads, and about 9 s in total.

## Decision
- **New module:** `src/components/home/valley-finale.ts`.
  - `coin-scene.ts` builds it while the loading count runs and compiles its shaders then. It stays hidden until `startValley`.
  - `three` and Rapier are passed in, so the module never imports them and stays in the on-demand chunk.
- **Switch and fallback:** `FINALE` in `IntroCards.tsx` selects `"valley"` or `"cascade"` (the original exit).
  - The cascade code is unchanged, and the scene falls back to it when the valley cannot be built or the hero's packs cannot be found.
- **What stays as it was:** the drop, the pile, the timings and the VV coin's presentation are unchanged.
  - The finale replaces only what used to follow the presentation (`EXIT_AT`).
- **Environment:** everything is procedural and real 3D geometry.
  - **Stone:** an irregular slab mesh. Its granite is shaded per pixel in world space: grain, speckles, cracks, lichen and weathering, with surface relief.
  - **Ground:** a field ground plane.
  - **Grass:** about 13k instanced tufts (4.5k on mobile) that sway in the wind.
  - **Sky:** a haze dome in the hero's colours, with outdoor reflections from a PMREM environment.
- **Products:** the hero's own five cut-out photographs on shaped bodies. Pouches are bulged and boxes are near-flat.
  - They are placed by casting the hero's on-screen pack boxes onto the stone from a solved camera. At the end of the move, each 3D pack covers its hero pack exactly.
  - They have fixed physics colliders and contact shadows.
- **Physics (Rapier):**
  - The stone is a trimesh collider made from the rendered surface; the field and the packs are colliders too.
  - The VV coin is tossed kinematically, then dropped as a dynamic body. Its impact gives every pile coin an outward velocity, larger for higher coins, and the coins collide and settle on their own.
- **Hand-over:**
  - At finale +1.75 s, `markIntroDone` fires: the hero's own entrance runs underneath and its packs reach their places.
  - At +2.9 s the canvas dissolves into the hero over 0.7 s.
  - `RUN_LIMIT` goes from 9 s to 10 s. Total intro is about 8.7–8.9 s in local dev runs.

## Consequences
- **Hero untouched:** the hero files are byte-identical to the checkpoint; the finale only reads the hero's pack positions.
- **Limitation, products:** they are 2.5D. No 3D packaging models exist, so each pack is its photograph on a shaped body. From the camera's angles they read as real packs, but a box photographed at an angle cannot be turned to show other sides.
- **Limitation, stone:** the stone is procedural, as the owner chose. It reads as convincing CGI rather than a photo-scan.
- **Coins at the dissolve:** coins left in the final frame fade out with the canvas, because the hero has no coins.
- **Loading cost:** building and compiling the valley adds about 0.3–0.6 s of main-thread work while the count shows, before the first coin drops. Dev mode doubles it because the intro mounts twice there.
- **Rollback:**
  - The loader: restore from `.git/checkpoints/pre-valley-finale-2026-12-14-loader/` (`SHA256SUMS`).
  - The hero: restore from `.git/checkpoints/pre-valley-finale-2026-12-14-hero/` (no file there changed).
  - Then delete `valley-finale.ts`, this ADR and `docs/reports/valley-finale-2026-12-14/`.
  - Whole-tree ref: `refs/checkpoints/pre-valley-finale-2026-12-14`.
  - For a quick switch-off without a restore, set `FINALE = "cascade"`.
