# ADR 0027: One scroll controller, sticky (not pinned) scroll scenes, review showcase

Date: 2026-12-13 · Status: accepted (owner requested the motion and review-section work)

## Context
A motion audit of the home page found: Lenis used duration-based easing (1.15 s per wheel notch, so scrolling trailed the hand);
the two ScrollTrigger pins (CategoryStories, ProcessSteps) toggled `position: fixed`, which Chrome records as full-viewport
layout shifts (desktop CLS 6.09 during one scroll of the home page) and needs pin-spacers that go stale; ScrollTrigger was
refreshed only on `load`, so later height changes left trigger positions wrong; the featured carousel set React state on every
horizontal scroll event (all cards re-rendered); phones re-measured every trigger when the address bar resized.
There is no review table; `testimonials` in `src/config/site.ts` is empty (the brochure has no reviews).

## Decision
- **One controller.** Lenis (lerp 0.12, touch native) stepped by `gsap.ticker`, `lenis.on("scroll", ScrollTrigger.update)`;
  no other rAF scroll loops. `ScrollTrigger.config({ ignoreMobileResize: true })`. `scrollToTarget()` in SmoothScroll.tsx is the
  one way to scroll programmatically (Lenis, or native `scrollIntoView` honouring `scroll-margin`).
- **Sticky scenes, no pins.** A scroll scene is a wrapper whose height is the runway plus a `position: sticky; top: 0; height:
  100vh` child; a ScrollTrigger without `pin` maps the wrapper to a scrubbed timeline. Runway heights are set by the component
  (recomputed on `refreshInit`) and removed on cleanup. Applied to CategoryStories, ProcessSteps and the review showcase.
- **Refresh on height change.** MotionManager refreshes ScrollTrigger (debounced 250 ms) when the document height changes.
- **Review showcase** (`ReviewShowcase.tsx`, data in `review-data.ts`): desktop with motion gets the sticky split-screen story,
  one scrubbed timeline drives every element; phones, tablets, reduced motion and no-JS get a static list (chosen in CSS).
  Only approved quotes from `src/config/site.ts` are shown; names are reduced to first name + initial and contact details are
  stripped. With no reviews, development builds show labelled placeholders and production shows the existing
  "collecting our first reviews" section. No ratings, counts or verification are ever invented.

## Consequences
Desktop CLS during scrolling 6.09 -> 0.20 (the rest is the opening intro's layout-property FLIP, unchanged); no pin-spacers;
wheel input reaches 50% of a notch in ~80-100 ms. The showcase only appears in production once real reviews are added.
Metrics and screenshots: `docs/reports/motion-2026-12-13/`.

## Addendum (2026-12-13, refinement pass): what made the page feel stuck, and the rules that follow
Instrumented audit (real Chrome, `docs/reports/motion-refinement-2026-12-13/`) found four causes, all fixed:
1. **The intro held the page on every load and every refresh** (scroll locked ~10 s after navigation, then forced to the top).
   Now: once per session (`sessionStorage["vv-intro"]`, read before paint by the layout's inline script, which hides the
   overlay with `html.intro-seen`); ~4 s instead of ~9 s; the first wheel, touch or scrolling key ends it at once and
   hands the page back immediately; the scroll lock is released at the hand-over, not after the fade; no bounce/elastic
   easing; the opening card is revealed with `clip-path` (paint only) instead of animating left/top/width/height.
   `intro-bail` (scripts late) is 5 s instead of 9 s.
2. **Reloading lost the visitor's place.** SmoothScroll's route reset also ran on first mount, and native restoration ran
   before sticky runways had their height. Positions are saved on `pagehide` per path and restored after `load` on a
   reload or back/forward navigation (`history.scrollRestoration = "manual"`).
3. **Grass canvas redrawn inside the scaling hero** was the stutter at the top (15-25 slow frames per pass; none with it
   off; WebGL particles were not the cause). The meadow holds still while the page scrolls and sways again at rest.
4. **Long held runway + double smoothing.** The review runway was 3,600 px of held scroll; every scrubbed scene smoothed
   again on top of Lenis (`scrub: 0.35-0.7`). Rules now: scrub `true` (Lenis is the only smoothing); a story change every
   45vh of scroll; runway = timeline length x step, so stills at either end are short.
Also removed: the full-screen PageLoader overlay that covered every other page for ~2 s after it had already rendered
(component file kept, not rendered); a photo spinning continuously beside the carousel; a scroll-rotated ring competing
with the rotating circle text; endless bird tweens while the hero is off screen (paused). Reveals: 0.8 s, `power3.out`,
smaller offsets, no word rotation, start at 94% of the viewport so content is in place before the visitor reaches it.
A float32 rounding bug in the particle disc (`angleBin`) that crashed product swaps on some packs was fixed.

Review showcase (DOE-style composition, real data only): the left column carries the review (who, verified, rating,
words, product, the customer's own `milestone` if given) and figures about published reviews (count, average of the
customers' own ratings; nothing shown when there are none); the right column adds two supporting cards beside the
spotlight: the product with catalogue pack sizes and shelf life, and the story's milestone and rating. Background
photographs are lifestyle and studio shots only (never marketing creatives with printed claims). Tablets get split cards
(no pinning), phones the list.
