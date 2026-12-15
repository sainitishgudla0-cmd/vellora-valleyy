# 0038: Living nature hero, hand-painted

Status: superseded 2026-12-15 by 0040 (code removed; see the checkpoint named there).
rejected as too realistic; it is in `refs/checkpoints/pre-anime-hero-2026-12-15`).

## Decision
- One illustrated style for the boy, robin, grass, flowers and table, on the page's ivory (`#f5f1e8`). No photography,
  except the five catalogue pack cut-outs, whose artwork is never redrawn: only light, a fine outline and a shadow.
- Painted sources are in `scripts/living-nature/`; `python scripts/living-nature/compose.py` builds the layers in
  `public/images/brand/living/` and `art.json`. File names carry a content hash because `/images` is served immutable.
- `LivingScene` animates the layers like drawn film: key poses that change within a few frames, with small moves between
  them. A 20 s round: he looks at the date, bites, chews, looks at the robin; the robin watches him, faces us, looks away.
  It never leaves the table. Packs and table do not move. One WebGL draw call, no library, paused off screen.
- A still painting is the first paint and stays with reduced motion or without WebGL.
- The navbar, the Anatomy glass and every other section are unchanged.

## Roll back
`git restore --source=refs/checkpoints/pre-anime-hero-2026-12-15 -- src/components/home/living public/images/brand/living scripts/living-nature tests/unit/living-hero.test.ts`
