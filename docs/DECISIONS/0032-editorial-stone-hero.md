# 0032 — Homepage hero: editorial stone still life

Date: 2026-12-14 · Status: in review (owner approval pending) · Branch: `frontend/home-motion`

## Context
The owner asked for a photographed-looking hero in the composition of the Floema reference: an oversized brand name behind a natural stone, with the products set out on the stone, scanned vegetation at its foot, and the existing headline, slogan and CTA placed with generous whitespace. A realistic bird that eats dry fruit is wanted later. The loading sequence is switched off for now.

## Decision
- **New hero:** `src/components/home/editorial/EditorialHero.tsx`. `page.tsx` renders it in place of `HomeExperience`. The loading sequence is not on the page; `HomeExperience` (with `INTRO_ENABLED = false`), `IntroCards` and `Hero` stay in the repo, unused.
- **Scene:** `src/components/home/editorial/stone-scene.ts` is real-time three.js, reached only through a dynamic import. It contains:
  - **Stone (photoreal refinement, 2026-12-14):** rock 10 of the scanned CC0 "Rock Moss Set 02" (Poly Haven, Kless Gyzen), a grey slab with its own real moss and lichen. It replaced `namaqualand_boulder_06` and the blended `mossy_rock` texture, which looked generic up close.
    - Built offline by `scripts/build-hero-stone.py` into `public/models/hero/stone/`: its region of the 8K maps at full resolution, the mesh subdivided twice and displaced by the scan's own 8K displacement map (128k triangles), with per-vertex moss and crevice masks.
    - Shaded exactly as scanned (no procedural blend). A half-size texture set paints first; the full set replaces it after 1.2 s (`data-stone-detail="hi"`), not on lite devices.
    - The renderer's pixel ratio follows the device and pinch-zoom (`visualViewport`), capped by a pixel budget, so zoomed views render more pixels instead of upscaling.
    - Moss: cushions of instanced CC0 `moss_01` sprigs, placed by the scan's own moss and crevice masks, each cushion one tint.
  - **Packs:** five catalogue cut-out photographs, each on a body inflated from its own silhouette (a pillow for pouches, a slab for boxes).
    - Each is set into the rock at the second-highest point under its base, leaning slightly with the slope.
    - Real shadows plus a contact shadow.
  - **Loose fruit:** dates, cashews and an almond at the front of the top, modelled procedurally with drawn colour and relief maps (wrinkled dates, cashews with their seam; `fruit.ts`) and shown at about 1.5× life size so they read at this distance.
  - **Plants:** scanned CC0 grasses, ferns and celandine at the stone's foot and in its cracks, with a very slight sway.
  - **Lighting:** like a product shoot (soft key, warm fill, rim, studio reflections), with Neutral tone mapping so the packaging colours stay true.
  - **Motion:** a still frame by design. Grass sway runs at 30 fps and the mouse adds a few millimetres of parallax. Rendering stops when the hero is off-screen, and under reduced motion there is a single frame.
- **Composition (refinement, same day):**
  - **Hero:** the stone spans about 60% of the desktop width. Its foot is anchored to the bottom of the hero (a slight bleed on desktop).
  - **Title:** the cashew pack's top overlaps the lower part of the "Velora Valley" wordmark.
  - **Page:** the hero background is a flat #F5F1E8, which the home header bar also uses (no darker band).
  - **Leaf shadow:** a blurred shadow of leaves sits at the top right (17% opacity, a slow sway that stops under reduced motion).
- **Copy:** existing wording only:
  - the "Velora Valley" wordmark;
  - "( Velora Valley · Anantapur )";
  - "Nature's Finest." and "straight from the valley.";
  - `site.description`;
  - "Explore our products".
- **Fallback:** without WebGL or on data saver, the pack photographs stand in a row (`data-hero-fallback`).
- **Bird (added 2026-12-14):** "Robin_ Bird" by Assets_Animated (CC BY 4.0), downloaded by the owner from Sketchfab; the original folder is kept unchanged as a backup.
  - **Web copy:** `public/models/hero/bird/` (about 6 MB, from 66 MB), made by `scripts/optimise-bird.py`. It keeps the rig, the mesh and all 12 clips; it prunes never-moving channels and redundant keys and resizes textures to 1024 px.
  - **Routine (`editorial/bird.ts`):** it uses the model's own clips throughout.
    - sits (Idle), looks about (procedural head and neck turns, Idle2 or Call now and then);
    - on a tap or click (the canvas `click` event, so taps and clicks alike, never a scroll), it flies off out of the frame (Fly, along a curve);
    - after 3–4.5 s it flies back and lands on its perch;
    - notices the fruit and tilts its head to inspect it;
    - hops over (Walk, with the clip's own root motion removed);
    - pecks with the Eat clip whose beak reaches lowest (Eat2), picking up a piece at the moment of contact;
    - raises its head to eat it, then sits again.
  - **Fruit:** eaten pieces are put back while it is away.
  - **Reduced motion:** the bird sits still and does not react.
  - **Credit:** in `public/models/hero/LICENSE.md` (with the download's `license.txt`) and visibly in the site footer (`data-credit="hero-robin"`).
- **Checkpoints:** both are whole-tree snapshots that leave out `public/images`.
  - `refs/checkpoints/pre-editorial-hero-2026-12-14` = `0353f8e…`: before this hero.
  - `refs/checkpoints/pre-hero-realism-2026-12-14` = `feab024…`: before the realism refinement.
  - `refs/checkpoints/pre-bird-2026-12-14` = `3a9ed8e…`: before the robin. To remove only the bird, set `BIRD_ENABLED = false`.
- **Revert:** restore `src/app/page.tsx` from that ref and delete `src/components/home/editorial/` and `public/models/hero/`.

## Limitations
- **Packs:** they are photographs on shaped bodies, not modelled packs. The cardboard boxes' photographs carry their own perspective.
- **Unified artwork:** `public/images/brand/hero-campaign.webp` was not inspected, because reading `public/images` is blocked for the agent. The scene is therefore built from separate assets under one shared light, not cut from that artwork.

## Photoreal refinement checkpoint
- Before the photoreal refinement: `refs/checkpoints/pre-photoreal-2026-12-14` (416806c).
- The bird now perches on the stone's right shoulder (0.44, 0.07), clear of the packaging; the fruit it eats is at (0.41, 0.22).

## Final 3D refinement (2026-12-14)
- Checkpoint before it: `refs/checkpoints/pre-final-3d-2026-12-14` (bdbba81).
- **Stone:** 1.5× wider (1.8 m; height capped at 0.28 of the width), with the same framing scale, so the products keep their size on screen. `scripts/flatten-hero-stone.py` presses the scan's domed top into a near-level shelf (±1.5 cm over the product zone). It shifts vertex columns so the dome goes level and medium knobs keep 30% of their height. The fine grain and the normal map are untouched, and the shift fades out over the first 10 cm down the sides, so the rim and faces stay as scanned.
- **Packs:** spaced across the wider shelf. Each pouch gets its own film: a drawn height field of folds, side-seal creases, top-seal creases and the crimped seal teeth, in the photo's UV space so the artwork is never moved. It becomes a few millimetres of real relief plus a normal map, under a laminate material (clearcoat over the print). Boxes are satin paperboard.
- **Meadow:** about 900 instanced scanned plants on desktop (420 on mobile, 220 on lite): grass_medium_02, the new CC0 grass_bermuda_01, fern_02 and celandine_01. They grow in drifts around the stone out to the frame's edges and are kept low enough to stay clear of the copy. Each plant has its own drier or greener tint, and the sway shader is instancing-aware.
- **Bird:** perches on the shelf's right end (0.59, 0.19), clear of the packs; the crumbs it eats are at (0.48, 0.31).
- **Framing:** a portrait phone uses span 1.05 and baseY 0.93. Any wider stage uses baseY 1.18 and span 0.75, narrowed below a 1.75:1 aspect, so the products clear the copy and the header when the page is zoomed.

## Corrections (2026-12-14, owner request; supersedes the 1.5× enlargement above)
- Checkpoint before it: `refs/checkpoints/pre-hero-corrections-2026-12-14` (30e81c3).
- **Stone:** back to its original size and framing: 1.2 m, rise cap 0.4, desktop span 0.5 and baseY 1.08; portrait phones span 0.9 and baseY 0.93. The flattened top is kept. Wider stages still narrow the span below a 1.75:1 aspect.
- **Packs:** re-art-directed for the 1.2 m shelf. The cashews stand tallest at the back; the raisins and the seed mix are forward of it and turned in by their own angles; the two boxes are smaller in front, so each pack is recognisable and overlaps little. Each pack uses its own catalogue cut-out (`packs.ts`; none is shared).
- **Grounding:** a photograph sees a pack's base from above, so its bottom edge rises away from its lowest point, and on a level shelf those parts hovered. Each point of the bottom band now slides along the camera's line of sight, down and back onto the stone. On screen the artwork neither moves nor stretches, but the base meets the rock in 3D, casts its footprint shadow, and the contact decal covers it. Only the true base outline is moved: rounded pouch corners and a box's far side are left alone.
- **Meadow:** denser (1500 desktop, 650 mobile, 300 lite), with a higher base density and more drifts, filling the stone's flanks and foot. It stays lower (no taller than the copy line), and the grass in front is short so the stone's face stays clear.
- **Bird:** perches at (0.5, 0.12) on the shelf's right end, clear of the seed-mix pouch; its crumbs are at (0.38, 0.21).

## Realism and mobile layout (2026-12-14, owner request; supersedes the line-of-sight grounding above)
- Checkpoint before it: `refs/checkpoints/pre-mobile-hero-2026-12-14` (5121a2c).
- **Real pack geometry (`editorial/packaging.ts`):**
  - **Pouches:** each is a parametric doypack built from its own cut-out's silhouette, so the artwork is never stretched. The filled body is about 0.3× its width deep, with flat top and side seals and a closed base gusset it stands on. A subtle film normal map is applied, and each row follows its silhouette.
  - **Cartons:** the cut-out's outline is reduced to a hexagon. When the photo shows three faces, the box's depth and turn are recovered from it orthographically, and every face (front, end, top) takes its own region of the photo. A frontal photo gets depth 0.3× its height, and its hidden faces take edge colours. The cartons are opaque paperboard.
- **Grounding:**
  - Every base sits at its own height: the median of the stone under its footprint.
  - Only the stone vertices under each footprint are pressed level, so a pack's base meets the rock without sinking or floating. The pads have a 2.5 cm soft edge, and the side faces stay as scanned.
  - A contact shadow sits under each footprint, rectangular for boxes.
  - Footprints are checked for overlap (oriented boxes), with the result in `data-pack-overlap`, which should be empty. Fruit is never placed under a pack.
- **Size:** packs are about 20% taller (raisins 0.37 m, cashews 0.46, seed mix 0.36; boxes shown at 0.156 and 0.18) and re-spaced so no footprints overlap.
- **Edge plant:** a single celandine with two grass blades, rooted in the deepest crevice on the shelf's left edge (`data-edge-plant`).
- **Mobile (< md):**
  - The hero is a flow layout: large centred title; "Nature's Finest." / "straight from the valley." / divider; the stone stage (height min(90vw, 460px), span 0.94, baseY 0.97, camera pitch 21°); the description; then the CTA.
  - On the home route, the header's mobile bar is hamburger left, logo centred, cart with its count right. Other pages keep their bar.
  - Carousel dots were not added: the hero has no slides, so the dots would be misleading.
  - Desktop composition is unchanged.

## Mobile reference match (2026-12-14, owner request)
- Checkpoint before it: `refs/checkpoints/pre-mobile-strict-2026-12-14` (c33118f).
- Phones have their own arrangement, `PACKS_MOBILE`; desktop keeps `PACKS`. The five packs are about 25% larger and drawn into one tight group:
  - raisins on the left, cashews in the centre (set back), seed mix on the right;
  - Dates Chocolate at front-left, Safawi at front-right.
  - They overlap a little on screen, but no two footprints overlap: `data-pack-overlap` is empty at 360, 390 and 430 px.
- The edge plant keeps 12 cm clear of every pack, so it never grows in front of one.
- Verified at 360, 390 and 430 px: the group begins just under the divider, the CTA is on the first screen, and there is no horizontal overflow.
- **Root cause of the owner's "same layout" screenshots:** the hero chose its phone or wide scene once, at page load. When the page reached phone width later (DevTools device mode, a resized window, a rotated tablet), the CSS switched to the phone flow but the scene kept the wide camera. The result was small packs at the bottom of a tall stage, with a large gap above them. Now the scene follows the same `(max-width: 767px)` query as the CSS and is rebuilt whenever the page crosses it (`data-layout` = phone or wide on the canvas).
- **Phone group, final:**
  - raisins h 0.5 at (−0.34, −0.04); cashews 0.62 at (0, −0.25); seed mix 0.49 at (0.34, −0.06);
  - Dates Chocolate 0.215 at (−0.17, 0.16); Safawi 0.25 at (0.18, 0.15).
  - baseY 1.05 (the rock's foot is cropped slightly); the stage is pulled up 6vw under the divider.
  - The group spans about 82% of the screen width at 360, 390 and 430 px. The cashews' top is about 15–20 px below the divider.

## Mobile hero matched to the owner's reference (2026-12-14)
- Checkpoint before it: `refs/checkpoints/pre-mobile-90-2026-12-14` (0d758e9).
- The reference image the owner sent with the "Hero realism & mobile layout" request was compared with the page at 360, 390 and 430 px. Seven regions (title, "Nature's Finest.", slogan, divider, product group, description, CTA) were measured on both, as fractions of the screen width, with side-by-side overlays.
- **Phone layout** (desktop `md:` classes unchanged):
  - **Header:** the home mobile bar is shorter (py-1) with a 100 px logo.
  - **Title:** 19vw. Its top padding scales with the width, offsetting the fixed header height.
  - **Tagline:** "Nature's Finest." at 6.8vw; the slogan at 3.7vw with a tight leading; then a short divider.
  - **Stage:** 60vw tall. The stone is framed wider than the screen (span 1.04) and its lower face fades into the page. The description is pulled 14vw up over that mist.
  - **CTA:** a pill shape (no clip-path) at 14px; same words and font.
  - **Leaf shadow:** larger, falling down the right side.
- **Phone product row (`PACKS_MOBILE`):**
  - Dates Chocolate (−0.27, 0.05) at front-left; raisins (−0.23, −0.09); cashews (0, −0.19), tallest; seed mix (0.23, −0.09); Safawi (0.34, 0.07) at front-right.
  - The group spans 80% of the width, and no footprints overlap.
  - Loose fruit keeps 5 cm clear of every pack (`fruitClear`).
  - The robin perches in the open front-centre (`perch`, `food`). The small plant grows at the back-left (`edgePlant`).
  - Desktop keeps the defaults.
- **Scene reports:** the scene writes `data-pack-rects` (each pack's on-screen box) for these layout checks.
- **Measured at 390 px:**
  - mean region-edge error 2.7% of the width (about 11 px);
  - product group 80.3% wide (reference 80%);
  - mean region IoU 0.53.
- **Differences kept on purpose:** the description copy is longer than the reference's, and the reference's text is about 10 px (too small to read). Also kept: the existing grey rock, the cream background, the italic serif CTA, and the header's ™ mark. There are no carousel dots, because the hero has no slides.
