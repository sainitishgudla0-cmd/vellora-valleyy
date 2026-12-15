# ADR 0036: The Harvest Valley hero

- Status: accepted (owner's creative reset, 2026-12-15). Supersedes the heroes of ADR 0032 and 0034 and the Living Valley. The Anatomy glass (ADR 0033) is kept and still fills on its own.
- Rollback: `refs/checkpoints/pre-hero-reset-2026-12-15` (64302fe), the whole tree including media, models and images.

## Decision
- **Idea:** the brand's mark is a valley of furrowed hills. The hero is that valley, made of the harvest: cashew mountains, a seed-mix meadow, hills of black raisins, Safawi dates and chocolate dates. Each real pack photograph stands behind the crest of its own harvest and links to its product. "Nature's Finest" stands behind the mountains; "straight from the valley" sits in the notch between them.
- **Stills, not WebGL.** The hills are rendered offline by `scripts/harvest-valley` (existing three.js and Rapier; nothing added) and shipped as transparent WebP, one per hill. The ingredients are illustrations; the packs are the catalogue photographs, not redrawn.
- **Three compositions**, each drawn and baked separately: `wide` (landscape), `mid` (portrait tablets), `tall` (phones). Positions are written to `src/components/home/harvest/art/*.json` by the bake.
- **Motion:** a CSS opening (hills, packs and headline rise), drifting mist, scroll and pointer depth (GSAP transforms). Still under reduced motion.

## Changing it
Edit `scripts/harvest-valley/config.mjs` (crest lines and pack spots are in screen pixels), then run `node scripts/harvest-valley/bake.mjs wide|mid|tall` (`--draft` for a quick look). It needs Chrome and a GPU. File names carry a content hash because `/images` is served as immutable.

## Removed
The 3D stone hero, the Living Valley, the film hero, the cylinder opening, the first photographic hero, their models, media, scripts, styles and tests. The unused coin preloader (`IntroCards`) is a separate feature and stays.
