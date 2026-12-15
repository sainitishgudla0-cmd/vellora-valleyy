# ADR 0034: The supplied film as the hero; the Anatomy glass on its own

- Status: accepted (owner direction, 2026-12-15). Rollback checkpoint: `refs/checkpoints/pre-video-hero-2026-12-15` (75be837).
- Context: the owner supplied a 10 s, 1280x720 film of the hero composition. It shows the brand, the headline and slogan, five packs on a stone, grass, a robin, the brand line and an "Explore Products" button. The owner wants it as the hero for now. The 3D stone hero (ADR 0032) is set aside, not deleted. The Anatomy glass (ADR 0033) is to fill on its own, with no link to the hero.

## Decision
- **The film is the hero** (`src/components/home/VideoHero.tsx`). The file is the owner's, byte-identical, at `public/media/hero/velora-hero.mp4`: H.264 plus an AAC track (muted), with the index before the data, so it can start playing before it has fully downloaded. Playback:
  - muted, inline, looping, no controls;
  - paused off screen;
  - the poster `velora-hero-poster.webp` is the film's own first frame, so there is no flash before playback and the hero still shows if the film cannot play;
  - reduced motion shows the first frame, still.
- **Loop:** frames at 0 s and 10.03 s are the same composition without the robin (the robin flies in and away), so the film loops without a visible jump. Mean pixel difference between them is 2.1/255, the same as one second of normal motion.
- **The filmed button is made real.** A transparent `next/link` to `/shop` (the hero's existing destination) is laid over it.
  - Its bounds, measured on frames at 0, 5 and 9.7 s (it never moves), are 1073,429 to 1226,467 of 1280x720. They are applied as percentages of a box with the film's own 16:9 shape, holding both the film and the link, so the link lines up at every size.
  - The hit area is at least 44 px. It is outlined on keyboard focus only.
- **Layout.** The section is `max(min(100svh - 76px, 56.25vw), 48.4vw)` tall. The film box covers it via container units.
  - Desktop: the whole composition shows.
  - Very wide screens: at most about 14% of the film's height is cropped, top and bottom combined (empty sky and grass only).
  - Portrait phones: the whole film at full width (390 px wide gives 219 px tall), never stretched or cropped.
  - The headline and brand line are in the page as screen-reader text (the film shows them).
- **The 3D hero is kept** behind `HERO_VARIANT` in `src/components/home/hero-variant.ts` (`"video"` now; `"stone"` restores EditorialHero). Its code, models, textures and dependencies are untouched. None of its files are requested while the film is live (checked in the browser).
- **The Anatomy glass fills on its own.** `HERO_POUR_LINKED = false` in `pour/bus.ts`: the hero publishes no pieces, and the glass ignores the hero. The linked code is kept. The glass scene (`pour/glass-pour.ts`) gets its own timeline from its section's position:
  - **Start:** the glass's middle is 85% of the way down the screen; the glass is empty.
  - **End:** the glass's middle is at 45%; the glass is full and still.
  - **Pieces:** each appears a little above the glass, inside the section. It grows from nothing as it starts to fall, then drops in.
  - **Physics:** the same baked Rapier pour, glass, food and materials as before. Never under way when the page opens, and reversible by scrolling back.

## Consequences
- **Phone readability:** the film's small text (the brand line, the button label) is hard to read at full width on a phone. The button's tap area is enlarged, but the composition is a landscape one. A dedicated portrait film, or real text under the film on phones, needs the owner's decision.
- **Pack labels:** the film's packs are generated, and some label text is garbled (e.g. "REEMIUM BLACK RAISINS", the Safawi sub-label). The wordmark carries "®" where the site uses "™". Kept as supplied, by instruction. A future film should be made from the real catalogue photographs.
- **Weight:** the film is 2.9 MB; it is 720p, so it is soft on very large screens.
