# ADR 0033: Hero-to-Anatomy glass pour

- Status: accepted (owner request, 2026-12-14). Rollback checkpoint: `refs/checkpoints/pre-glass-pour-2026-12-14` (7da5053).
- Context: the owner asked for the dry-seeds glass animation to become one scroll-driven sequence. Pieces rest on the hero stone, roll off as the visitor scrolls, fall, and fill the glass in the Anatomy section. The owner confirmed two points:
  - the glass is the glass-bowl experiment's (ADR 0029, kept in `.git/checkpoints/bowl-experiment-2026-12-14`);
  - the glass replaces the particle pack in the centre of the Anatomy section.

## Decision
- **Reuse, not a new animation.** `src/components/home/pour/seed-kit.ts` takes from `bowl-scene.ts`:
  - the glass's dimensions and lathe profile;
  - the procedural food (dates, almonds, cashews, pistachios, pumpkin and sunflower seeds) and its materials and bump textures;
  - the collider data.

  The glass material (transmission, IOR 1.5, attenuation, dispersion on desktop) and the gold rim band are the experiment's.
- **Physics, deterministic.** `scripts/bake-glass-pour.ts` runs the experiment's Rapier set-up:
  - thick cuboid walls, the same colliders, friction, restitution, damping and CCD;
  - the same sideways-speed cap.

  It drops the 22 pieces of `POUR` one by one and records every frame at 60 Hz into `public/models/pour/pour.bin` (about 90 KB). The site plays that recording back against scroll position: the same pour on every visit, exactly reversible, and no physics engine download on the homepage. The bake tries seeds until every piece ends inside the glass (no wall poke) with a fill above 72% (picked: fill 0.88).
- **Hero** (`stone-scene.ts`, option `spill`): the same 22 pieces, at the hero fruit's scale, rest in a seeded scatter on the open centre of the stone. They stay clear of the packs, the bird's perch and its path, and the existing loose fruit.
  - Each has a path forward to the stone's front edge. Scroll rolls it along that path, slowly at first: distance goes as the square of progress, and the piece turns about its rolling axis.
  - The hero publishes the spill through `pour/bus.ts` (types only, no three.js in the first bundle).
- **Glass scene** (`pour/glass-pour.ts`): a transparent canvas fixed over the page, under the header (z-index 40), with a long-lens camera whose units are CSS px.
  - The glass sits in the Anatomy product slot, tilted 30° so the fill shows.
  - At the stone's edge each piece is handed over in the same frame (the hero hides it and this scene shows it), at the same place, size and orientation on screen.
  - It falls on a cubic Hermite curve. The curve keeps the speed it had leaving the stone at one end and matches the bake's drop speed at the other, so the motion has no jump. The piece turns once on the way and grows as it nears the viewer.
  - It then follows the recorded physics, interpolated between frames.
- **Timeline** (recomputed from the layout every frame, all in scroll px):
  - The first piece reaches the rim when the glass's mouth is low on the screen.
  - The glass has settled when it reaches the middle of the screen.
  - Rolls and falls are staggered back from each arrival, centre pieces first.
  - No pinning: page layout and other scroll interactions are unchanged.
- **Anatomy section**: in glass mode there is no particle pack, and the pack photos and their drop shadow are hidden. The heading, the features, the category dots and the pause button keep their rotation on a timer.
- **Fallbacks**:
  - Reduced motion, no WebGL, a data-saver connection, a failed load or a lost context bring back the particle pack exactly as before (`startParticles`).
  - If the stone has not loaded, pieces enter from above the screen.

## Consequences
- The homepage fetches the glass module and the 90 KB bake only on capable devices, in parallel with the hero.
- The glass's refraction pass is full-screen when it renders. It runs only while the glass or a falling piece is on screen and the scroll position changed, at half resolution on phones and low-power devices.
- To change the pour (counts, kinds, scale), edit `POUR` and `GLASS_SCALE`, then rerun the bake. `tests/unit/glass-pour.test.ts` checks that the bake matches `POUR` and ends settled inside the glass.
- **Rollback:** restore the files changed here from `refs/checkpoints/pre-glass-pour-2026-12-14`:
  - `stone-scene.ts`, `EditorialHero.tsx` and `ParticleStory.tsx`;
  - delete `src/components/home/pour/`, `scripts/bake-glass-pour.ts`, `public/models/pour/`, `tests/unit/glass-pour.test.ts` and this ADR.
