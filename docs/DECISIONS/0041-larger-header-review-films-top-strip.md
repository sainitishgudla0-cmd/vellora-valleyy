# 0041. Larger header, films in the review story, announcement strip on top

Date: 2026-12-15 · Status: accepted (owner request)

## Decision
- **Header.** Same structure and colours, larger. One height, `--header-h` in `globals.css` (72 px phones and tablets, 86 / 96 / 104 px from 1024 / 1280 / 1536 px); the bar, hero height, scroll padding and sticky offsets all read it. Type, gaps and logo scale with the window so the longest label never reaches the cart.
- **Announcement strip.** The five-category ticker that sat under the hero is now `AnnouncementStrip`, above the header on every page (`--strip-h`, 32 / 36 px). It scrolls away; the header sticks. `HeroTicker` is removed.
- **Films.** `REVIEW_FILMS` (review-data.ts) adds the owner's three films as steps of the existing scroll story: spotlight video, words, product card, and a still in each background column. A film plays, muted, only while its step is active and the section is on screen, with a pause button.
- **Honesty.** Films are labelled "Velora Valley film", carry no rating, quote marks or milestone, and are not counted as reviews. With no published reviews, production shows the films under "Stories from our table" and keeps the "We're collecting our first reviews" section below. Real reviews, once added to `testimonials`, are woven between the films.
- **Graph.** An SVG path beside the stepper, one node per step, drawn by the same scroll position. It shows order only: no axis, no values, because no such data exists. Nodes are clickable; the stepper buttons are the keyboard route.

## Third film
`IMG_0893.MP4` (1512×2688, 42.0 s, 30 fps, HEVC, HDR/HLG, AAC) is kept byte-for-byte as `public/videos/velora-hero-review-03.mp4` on the owner's machine (83 MB, gitignored: the page does not use it). Browsers without HEVC cannot play it, so the page uses `velora-hero-review-03-h264.mp4`: 1080×1920, every frame, SDR, original audio stream copied, index first (26 MB).

## Rollback
`git` ref `refs/checkpoints/pre-nav-review-films-2026-12-15`.
