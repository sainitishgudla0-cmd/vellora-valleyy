# 0039: A garden from edge to edge, with rabbits, birds and butterflies

Status: superseded 2026-12-15 by 0040 (code removed; see the checkpoint named there).

## Decision
- The clearing no longer floats on ivory. It is laid into two garden paintings that run past both edges of any screen the
  stylesheet allows; `tests/unit/living-hero.test.ts` checks that reach. Only the top edge, grass against ivory, is open.
- Two builds of the picture: `wide` (landscape) and `tall` (portrait), chosen by `<picture>`, the stylesheet and
  `LivingScene` with the same question. Portrait is lighter and keeps the animals inside a narrow screen.
- Companions are painted pose sheets in the same style, on one `friends` sheet: a sitting rabbit, a rabbit that sniffs and
  hops 92 px out and back every 23 s, a blue tit, a sparrow, four butterflies. All small; the boy stays the subject.
- The canvas now covers the hero's visible area only, not the part of the picture that is off screen.

## Roll back
`git restore --source=refs/checkpoints/pre-garden-hero-2026-12-15 -- src/components/home/living public/images/brand/living scripts/living-nature tests/unit/living-hero.test.ts`
(then delete files in `public/images/brand/living` that `art.json` does not name).
