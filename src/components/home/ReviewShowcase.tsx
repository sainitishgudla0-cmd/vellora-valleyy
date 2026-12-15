"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Showcase, ShowcaseReview, ShowcaseStats } from "./review-data";
import { gsap, ScrollTrigger, SplitText, useGSAP } from "@/lib/gsap";
import { scrollToTarget } from "@/components/motion/SmoothScroll";
import { Stars } from "@/components/ui/Ornaments";
import { cn } from "@/lib/format";

/**
 * Customer review showcase: one scroll-driven story on every screen. Desktop: a sticky split stage. Tablets and phones:
 * the same story in a stacked sticky stage (counter, three-column gallery with the selected media, words, progress),
 * scrubbed by native touch scrolling. Reduced motion, any screen: a static list of split cards.
 *
 * Desktop with motion (CSS: lg + prefers-reduced-motion: no-preference) renders the stage:
 *   left  - heading, odometer, published-review figures, the active review (who, rating, words, product, milestone)
 *           and a stepper whose rail draws with the scroll;
 *   right - drifting columns of product photographs, a central spotlight with a focus frame, and two supporting cards
 *           (the product with its catalogue pack sizes, and the customer's milestone and rating).
 * One scrubbed GSAP timeline owns every moving part, so they all read the same scroll position and cannot drift apart:
 *   progress 0 .. HOLD | step 1 | step 2 | ... | step n-1 | HOLD .. 1
 * Every unit of the timeline is STEP_VH of scroll, so a story changes every half screen; the stage sticks with CSS
 * position: sticky (no ScrollTrigger pin, no position: fixed toggling) and is followed 1:1 (scrub: true; Lenis already
 * smooths the wheel, a second smoothing on top made the scene trail the hand).
 * The owner's films are steps of this story too (ADR 0041): they play, muted, only while their step is active and the
 * section is on screen. Beside the stepper, a path graph draws itself from step to step; it plots the order of the
 * stories and nothing else (no axis, no values).
 * Everything shown is real: figures come from published reviews only, product facts from the catalogue.
 */
const HOLD = 0.25; // timeline units of stillness at the start and end of the run
const STEP_VH = 45; // vertical scroll per timeline unit (one review change), in vh
const STEP_VH_MOBILE = 50; // a little more finger travel per review on phones and tablets
const SHOT_IN = "inset(6% 0% 6% 0% round 0px)"; // incoming media opens along the Y axis
/** Where the graph's nodes sit across its width, step after step: a drawn line, not a measurement. */
const GRAPH_X = [0.1, 0.66, 0.3, 0.9, 0.46, 1];
const SHOT_OPEN = "inset(0% 0% 0% 0% round 0px)";

const pad = (n: number) => String(n).padStart(2, "0");

export function ReviewShowcase({ showcase }: { showcase: Showcase }) {
  const { reviews, masonry, mode, stats } = showcase;
  const section = useRef<HTMLElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const wrapM = useRef<HTMLDivElement>(null);
  const n = reviews.length;
  const ctl = useRef<StoryControl>({ paused: false, sync() {} });
  const [paused, setPaused] = useState(false);
  const toggleFilm = () => {
    ctl.current.paused = !ctl.current.paused;
    setPaused(ctl.current.paused);
    ctl.current.sync();
  };
  const films = mode === "films"; // no published reviews yet: the section does not speak for customers
  const eyebrow = films ? "( On film )" : "( Kind words )";
  const heading = films ? "Stories from our table" : "From our customers";
  const titleId = films ? "films-title" : "reviews-title";

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      // the same story, scrubbed by the same scroll, on every screen: desktop split stage, or the stacked mobile stage
      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => buildStory(wrap.current!, n, { stepVh: STEP_VH, unit: "100vh", ctl: ctl.current }));
      mm.add("(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)", () => buildStory(wrapM.current!, n, { stepVh: STEP_VH_MOBILE, unit: "100svh", ctl: ctl.current }));
      return () => mm.revert();
    },
    { scope: section, dependencies: [n] },
  );

  const columns = [0, 1, 2].map((c) => masonry.filter((_, i) => i % 3 === c));

  return (
    <section ref={section} className="relative bg-forest text-cream" aria-labelledby={titleId} data-review-mode={mode}>
      {/* ───────────── desktop stage ───────────── */}
      <div ref={wrap} className="relative hidden lg:block lg:motion-reduce:hidden">
        <div className="grain sticky top-0 h-screen overflow-hidden">
          <div className="edge-dash absolute inset-x-0 top-0 z-20 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
          <div className="relative z-10 grid h-full grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            {/* left: the words */}
            <div className="relative flex h-full flex-col border-r border-cream/15 px-[clamp(1.5rem,3.4vw,4rem)] pb-[clamp(1.25rem,3.5vh,2.5rem)] pt-[calc(var(--header-h)+clamp(0.75rem,2.6vh,1.75rem))]">
              {/* decorative (out of flow): an oversized opening quote mark behind the testimonial, a diamond on the divider */}
              <span data-deco aria-hidden className="serif-quote pointer-events-none absolute left-[clamp(0.5rem,1.6vw,2rem)] top-[40%] select-none text-[clamp(11rem,17vw,17rem)] leading-none text-gold-light/[0.1]">
                &ldquo;
              </span>
              <span data-deco aria-hidden className="pointer-events-none absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 translate-x-1/2 rotate-45 border border-gold-light/70 bg-forest" />
              <div className="flex items-baseline justify-between gap-4">
                <p className="eyebrow whitespace-nowrap text-[11px] text-cream/60">{eyebrow}</p>
                {mode === "placeholder" && <PlaceholderNote />}
              </div>
              {/* heading over the odometer; on short screens (<= 820px tall) side by side to leave room for the stepper */}
              <div className="flex flex-col [@media(max-height:820px)]:flex-row [@media(max-height:820px)]:items-end [@media(max-height:820px)]:justify-between [@media(max-height:820px)]:gap-4">
                <h2 id={titleId} className="mt-2 text-[clamp(2.2rem,min(3.4vw,6vh),3.6rem)] uppercase leading-[0.9]">
                  {heading}
                </h2>
                <div className="mt-[clamp(0.6rem,2vh,1.5rem)] flex shrink-0 items-end gap-3 [@media(max-height:820px)]:mt-0" aria-hidden>
                  <span className="eyebrow pb-2 text-[11px] text-cream/60">Story</span>
                  <span className="relative block h-[clamp(2.6rem,min(5.4vw,8vh),4.8rem)] overflow-hidden font-display text-[clamp(2.6rem,min(5.4vw,8vh),4.8rem)] font-bold leading-none text-gold-light">
                    <span data-rv-strip className="block">
                      {reviews.map((r, i) => (
                        <span key={r.id} className="block h-[clamp(2.6rem,min(5.4vw,8vh),4.8rem)]">
                          {pad(i + 1)}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="pb-2 font-display text-[22px] text-cream/50">/ {pad(n)}</span>
                </div>
              </div>
              <StatsLine stats={stats} mode={mode} />

              {/* testimonials, stacked in one cell */}
              <div className="mt-[clamp(0.75rem,2.4vh,1.5rem)] grid min-h-0 flex-1">
                {reviews.map((r, i) => (
                  <article key={r.id} data-rv-pane aria-hidden={i !== 0} className="[grid-area:1/1]" aria-label={`Story ${i + 1} of ${n}`}>
                    <ReviewBody r={r} paused={paused} onToggleFilm={toggleFilm} />
                  </article>
                ))}
              </div>

              {/* milestone stepper: an SVG rail that draws with the scroll, a marker that travels to the active step */}
              <nav aria-label="Stories" className="relative mt-3">
                <svg className="pointer-events-none absolute left-[7px] top-2 h-[calc(100%-16px)] w-3 overflow-visible" viewBox="0 0 12 100" preserveAspectRatio="none" aria-hidden>
                  <path d="M6 0 C 11 20, 1 30, 6 50 S 11 80, 6 100" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.2" />
                  <path data-rv-rail d="M6 0 C 11 20, 1 30, 6 50 S 11 80, 6 100" fill="none" stroke="#f4cb4d" strokeWidth="1.6" />
                </svg>
                <span data-rv-marker className="absolute left-0 top-[5px] h-[26px] w-[26px] rounded-full border border-gold-light/70 bg-forest-deep shadow-[0_0_0_4px_rgba(244,203,77,0.12)]" aria-hidden>
                  <span className="absolute inset-[7px] rounded-full bg-gold-light" />
                </span>
                {/* the story graph: one node per step, level with its row; laid out, drawn and lit by buildStory */}
                <svg data-rv-graph className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden>
                  <path data-rv-graph-base fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />
                  <path data-rv-graph-line fill="none" stroke="#f4cb4d" strokeWidth="2.5" strokeLinecap="round" />
                  {reviews.map((r) => (
                    <g key={r.id} data-rv-node className="group/node pointer-events-auto cursor-pointer">
                      <line stroke="currentColor" strokeWidth="1" strokeDasharray="1 5" strokeLinecap="round" className="pointer-events-none opacity-20 transition-opacity duration-300 group-data-[on]/node:opacity-50" />
                      <circle r="14" fill="transparent" />
                      <circle r="5" strokeWidth="1.5" className="fill-forest stroke-cream/45 transition-colors duration-300 group-hover/node:stroke-gold-light group-data-[on]/node:fill-gold-light group-data-[on]/node:stroke-gold-light" />
                    </g>
                  ))}
                  <g data-rv-dot>
                    <circle r="15" className="fill-gold-light/15" />
                    <circle r="9" fill="none" strokeWidth="1.5" className="stroke-gold-light" />
                  </g>
                </svg>
                <ol className="space-y-0.5">
                  {reviews.map((r, i) => (
                    <li key={r.id} data-rv-step>
                      <button
                        type="button"
                        className="group flex w-full items-baseline gap-4 rounded-md py-[clamp(0.1rem,0.5vh,0.35rem)] pl-10 text-left outline-offset-2 [@media(max-height:820px)]:leading-tight"
                        aria-current={i === 0 ? "step" : undefined}
                      >
                        <span className="font-mono text-[11px] tracking-[0.18em] text-cream/60">{pad(i + 1)}</span>
                        <span className="font-display text-[15px] font-medium tracking-[-0.005em] transition-colors group-hover:text-gold-light">{r.theme}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
            </div>

            {/* right: spotlight and its supporting cards over drifting photo columns (decorative: the words are on the left) */}
            <div className="relative h-full overflow-hidden" aria-hidden>
              <div className="absolute inset-0 grid grid-cols-3 gap-3 px-3 opacity-[0.5] [mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_86%,transparent)]">
                {columns.map((col, c) => (
                  <div key={c} data-rv-col className={cn("flex flex-col gap-3 will-change-transform", c === 1 && "pt-24")}>
                    {[...col, ...col].map((src, i) => (
                      <div
                        key={`${src}-${i}`}
                        className={cn("relative w-full overflow-hidden rounded-[10px]", (i + c) % 3 === 0 ? "aspect-[3/4]" : (i + c) % 3 === 1 ? "aspect-square" : "aspect-[4/5]")}
                      >
                        <Image src={src} alt="" fill sizes="14vw" className="object-cover grayscale-[15%]" />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(15,46,32,0.08)_30%,rgba(15,46,32,0.6)_82%)]" />
              <div data-deco className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_34%_44%_at_50%_54%,rgba(244,203,77,0.16),transparent_72%)]" />

              <div className="absolute inset-0 flex items-center justify-center px-[clamp(4.5rem,8vw,9rem)] pb-[clamp(1.25rem,3vh,2.5rem)] pt-[calc(var(--header-h)+clamp(0.9rem,3vh,2.25rem))]">
                {/* the selected media: a tall portrait on the middle column; taller than before, not wider (width capped near the column) */}
                <div className="relative aspect-[3/5] h-full max-h-[740px] max-w-[min(100%,calc(32vw-26px))]">
                  {/* focus frame: settles onto each new photograph */}
                  <div data-rv-focus className="absolute inset-0 will-change-transform">
                    <Brackets />
                  </div>
                  <div className="absolute inset-[10px] overflow-hidden rounded-[6px] bg-forest-deep shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]">
                    {reviews.map((r) => (
                      <div key={r.id} data-rv-shot className="absolute inset-0 will-change-transform">
                        {r.video ? (
                          <video src={r.video} poster={r.spotlight} muted playsInline loop preload="none" className="h-full w-full object-cover" />
                        ) : (
                          <Image src={r.spotlight} alt="" fill sizes="(min-width: 1024px) 30vw, 1px" className="object-cover" />
                        )}
                        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-forest-deep/70 to-transparent" />
                      </div>
                    ))}
                  </div>

                  {/* supporting cards, one pair per review, overlapping the frame's corners */}
                  {reviews.map((r, i) => (
                    <div key={r.id} data-rv-aside className="pointer-events-none absolute inset-0">
                      <MilestoneCard r={r} index={i} n={n} />
                      {r.product && <ProductCard p={r.product} low={r.kind === "film"} />}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="edge-dash absolute inset-x-0 bottom-0 z-20 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
        </div>
      </div>

      {/* ───────────── tablets and phones: the same scrubbed story, stacked in one screen ───────────── */}
      <div ref={wrapM} data-rv-stage="mobile" className="relative lg:hidden motion-reduce:hidden">
        <div className="grain sticky top-0 flex h-[100svh] flex-col overflow-hidden pb-[max(1rem,2.5svh)] pt-[calc(var(--header-h)+0.75rem)]">
          <div className="edge-dash absolute inset-x-0 top-0 z-20 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
          <div className="container-site relative z-10 flex shrink-0 items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow text-[10.5px] text-cream/60">{eyebrow}</p>
              <h2 id={`${titleId}-stage`} className="mt-1 text-[clamp(1.6rem,6.4vw,2.8rem)] uppercase leading-[0.9]">
                {heading}
              </h2>
            </div>
            <div className="flex shrink-0 items-end gap-1.5" aria-hidden>
              <span className="relative block h-[clamp(2.2rem,9vw,3.2rem)] overflow-hidden font-display text-[clamp(2.2rem,9vw,3.2rem)] font-bold leading-none text-gold-light">
                <span data-rv-strip className="block">
                  {reviews.map((r, i) => (
                    <span key={r.id} className="block h-[clamp(2.2rem,9vw,3.2rem)]">
                      {pad(i + 1)}
                    </span>
                  ))}
                </span>
              </span>
              <span className="pb-1 font-display text-[15px] text-cream/50">/ {pad(n)}</span>
            </div>
          </div>

          {/* gallery: drifting photo columns, the selected media on the middle column with its focus frame */}
          <div className="relative mt-3 min-h-0 flex-1" aria-hidden>
            <div className="absolute inset-0 grid grid-cols-3 gap-2 px-2 opacity-[0.5] [mask-image:linear-gradient(to_bottom,transparent,#000_12%,#000_88%,transparent)]">
              {columns.map((col, c) => (
                <div key={c} data-rv-col className={cn("flex flex-col gap-2 will-change-transform", c === 1 && "pt-16")}>
                  {/* each image once: the phone stage is short enough that the 18% drift never runs out of column */}
                  {col.map((src, i) => (
                    <div
                      key={`${src}-${i}`}
                      className={cn("relative w-full overflow-hidden rounded-[8px]", (i + c) % 3 === 0 ? "aspect-[3/4]" : (i + c) % 3 === 1 ? "aspect-square" : "aspect-[4/5]")}
                    >
                      <Image src={src} alt="" fill sizes="(max-width: 1023px) 34vw, 1px" className="object-cover grayscale-[15%]" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(15,46,32,0.08)_30%,rgba(15,46,32,0.6)_82%)]" />
            <div data-deco className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_42%_46%_at_50%_50%,rgba(244,203,77,0.16),transparent_72%)]" />
            <div className="absolute inset-0 flex items-center justify-center py-1">
              <div className="relative aspect-[3/5] h-full max-h-[56svh] max-w-[58%]">
                <div data-rv-focus className="absolute inset-0 will-change-transform">
                  <Brackets />
                </div>
                <div className="absolute inset-[8px] overflow-hidden rounded-[6px] bg-forest-deep shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)]">
                  {reviews.map((r) => (
                    <div key={r.id} data-rv-shot className="absolute inset-0 will-change-transform">
                      {r.video ? (
                        <video src={r.video} poster={r.spotlight} muted playsInline loop preload="none" className="h-full w-full object-cover" />
                      ) : (
                        <Image src={r.spotlight} alt="" fill sizes="(max-width: 1023px) 60vw, 1px" className="object-cover" />
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-forest-deep/60 to-transparent" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* the words, stacked in one cell; long quotes are clamped on screen (the full text stays in the document) */}
          <div className="container-site relative z-10 mt-3 grid shrink-0 [&_[data-rv-quote]]:line-clamp-4 [&_[data-rv-quote]]:text-[16px] md:[&_[data-rv-quote]]:text-[19px]">
            <span data-deco aria-hidden className="serif-quote pointer-events-none absolute -top-3 right-8 select-none text-[8.5rem] leading-none text-gold-light/[0.09]">
              &rdquo;
            </span>
            {reviews.map((r, i) => (
              <article key={r.id} data-rv-pane aria-hidden={i !== 0} className="[grid-area:1/1]" aria-label={`Story ${i + 1} of ${n}`}>
                <ReviewBody r={r} compact stage paused={paused} onToggleFilm={toggleFilm} />
              </article>
            ))}
          </div>

          {/* progress: one segment per review, filling as the story moves on */}
          <div className="container-site relative z-10 mt-3 flex shrink-0 gap-1.5" aria-hidden>
            {reviews.map((r) => (
              <span key={r.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-cream/15">
                <span data-rv-seg className="block h-full w-full bg-gold-light" />
              </span>
            ))}
          </div>
          <div className="edge-dash absolute inset-x-0 bottom-0 z-20 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
        </div>
      </div>

      {/* ───────────── reduced motion (any screen): split cards on tablets, a list on phones ───────────── */}
      <div className="grain relative hidden motion-reduce:block">
        <div className="edge-dash absolute inset-x-0 top-0 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
        <div className="container-site relative py-14 md:py-20">
          <p className="eyebrow text-[11px] text-cream/60">{eyebrow}</p>
          <h2 className="mt-3 text-[clamp(2.2rem,8vw,3.6rem)] uppercase leading-[0.9]" id={`${titleId}-list`}>
            {heading}
          </h2>
          {mode === "placeholder" && (
            <div className="mt-4">
              <PlaceholderNote />
            </div>
          )}
          <StatsLine stats={stats} mode={mode} />
          <nav aria-label="Stories" className="scrollbar-none -mx-4 mt-6 flex gap-2 overflow-x-auto overflow-y-hidden px-4 pb-1">
            {reviews.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  const el = document.getElementById(r.id);
                  if (el) scrollToTarget(el); // the card's scroll-margin keeps it clear of the header
                }}
                className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-cream/25 px-4 text-[13px] hover:border-gold-light"
              >
                <span className="font-mono text-[11px] text-gold-light">{pad(i + 1)}</span>
                {r.theme}
              </button>
            ))}
          </nav>
          <ol className="mt-8 grid gap-5">
            {reviews.map((r, i) => (
              <li
                key={r.id}
                id={r.id}
                className="scroll-mt-24 overflow-hidden rounded-[14px] border border-cream/15 bg-forest-deep/40 md:grid md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]"
                data-reveal="up"
              >
                <MiniStage r={r} index={i} n={n} masonry={masonry} />
                <div className="p-5 md:flex md:flex-col md:justify-center md:p-7">
                  <p className="eyebrow text-[10.5px] text-cream/55">{r.theme}</p>
                  <div className="mt-3">
                    <ReviewBody r={r} compact />
                  </div>
                  {r.product && r.product.packs.length > 0 && <p className="mt-3 text-[11.5px] text-cream/50">Packs: {r.product.packs.join(" · ")}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="edge-dash absolute inset-x-0 bottom-0 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
      </div>
    </section>
  );
}

/** Figures about the published reviews: shown only when they exist (nothing is estimated or rounded up). */
/** Tablets and phones: the same three-column idea, small and static. Side columns keep their normal size; the middle (selected) media is taller. */
function MiniStage({ r, index, n, masonry }: { r: ShowcaseReview; index: number; n: number; masonry: string[] }) {
  // never show the reviewed product (or the selected image) beside itself
  const own = r.product ? `/products/${r.product.slug}/` : null;
  const pool = masonry.filter((src) => !src.startsWith("/videos/") && src !== r.spotlight && !(own && src.includes(own)));
  const m = pool.length;
  // the pool alternates lifestyle/front per product: left takes two lifestyles, right two fronts of the next two products
  const pick = (...ks: number[]) => (m >= 2 ? ks.map((k) => pool[(4 * index + k) % m]) : []);
  const cols = [pick(0, 2), pick(5, 7)];
  return (
    <div className="relative grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.8fr)_minmax(0,0.8fr)] gap-2 overflow-hidden px-2 py-4 md:h-full md:items-center md:py-6" aria-hidden={!r.video}>
      {cols.map((srcs, c) => (
        <div
          key={c}
          data-rv-mini-side
          className={cn(
            "flex flex-col gap-2 self-stretch opacity-50 [mask-image:linear-gradient(to_bottom,transparent,#000_16%,#000_84%,transparent)]",
            c === 0 ? "order-1 pt-8" : "order-3 -mt-4",
          )}
        >
          {srcs.map((src, k) => (
            <div key={k} className={cn("relative w-full shrink-0 overflow-hidden rounded-[8px]", (k + c) % 2 ? "aspect-square" : "aspect-[3/4]")}>
              <Image src={src} alt="" fill sizes="22vw" className="object-cover grayscale-[15%]" />
            </div>
          ))}
        </div>
      ))}
      <div data-rv-mini-main className="relative order-2 aspect-[2/3] max-h-[min(62svh,560px)] w-full justify-self-center">
        <Brackets />
        <div className="absolute inset-[7px] overflow-hidden rounded-[6px] bg-forest-deep shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)]">
          {r.video ? (
            <video src={r.video} poster={r.spotlight} controls playsInline preload="none" className="h-full w-full object-cover" />
          ) : (
            <Image src={r.spotlight} alt="" fill sizes="(min-width: 768px) 28vw, 48vw" className="object-cover" />
          )}
        </div>
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-cream px-2.5 py-0.5 font-mono text-[10.5px] tracking-[0.16em] text-forest-deep">
          {pad(index + 1)} / {pad(n)}
        </span>
      </div>
    </div>
  );
}

/** What the film button and the running story share: the visitor's pause, and a way to apply it. */
interface StoryControl {
  paused: boolean;
  sync: () => void;
}

/**
 * Builds the scrubbed story inside one stage (desktop or mobile) and returns its cleanup. Every moving part is optional
 * except panes and shots, so both stages share this code: one timeline, one ScrollTrigger, one scroll position.
 */
function buildStory(root: HTMLElement, n: number, { stepVh, unit, ctl }: { stepVh: number; unit: string; ctl: StoryControl }) {
  const q = gsap.utils.selector(root);
  const panes = q<HTMLElement>("[data-rv-pane]");
  const shots = q<HTMLElement>("[data-rv-shot]");
  const asides = q<HTMLElement>("[data-rv-aside]");
  const rows = q<HTMLElement>("[data-rv-step]");
  const segs = q<HTMLElement>("[data-rv-seg]");
  const marker = q<HTMLElement>("[data-rv-marker]")[0];
  const strip = q<HTMLElement>("[data-rv-strip]")[0];
  const rail = q<SVGPathElement>("[data-rv-rail]")[0];
  const cols = q<HTMLElement>("[data-rv-col]");
  const focus = q<HTMLElement>("[data-rv-focus]")[0];
  const videos = q<HTMLVideoElement>("[data-rv-shot] video");

  const graph = buildGraph(root, rows);

  const total = HOLD * 2 + Math.max(1, n - 1);
  // runway: the stage (one screen) sticks while the wrapper scrolls past; scroll distance = timeline length
  const runway = () => {
    root.style.height = `calc(${unit} + ${total * stepVh}vh)`;
  };
  runway();

  // words of each quote, for the progressive reveal (words only: no re-split needed on resize)
  const splits = panes.map((p) => SplitText.create(p.querySelector("[data-rv-quote]")!, { type: "words" }));

  gsap.set(panes.slice(1), { autoAlpha: 0 });
  gsap.set(shots.slice(1), { autoAlpha: 0, scale: 1.03, clipPath: SHOT_IN });
  gsap.set(asides.slice(1), { autoAlpha: 0, y: 16 });
  gsap.set(rows, { opacity: (i) => (i === 0 ? 1 : 0.42) });
  gsap.set(segs, { scaleX: (i) => (i === 0 ? 1 : 0), transformOrigin: "0% 50%" });
  const len = rail?.getTotalLength() ?? 0;
  if (rail) gsap.set(rail, { strokeDasharray: len, strokeDashoffset: len });

  const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
  tl.set({}, {}, total); // fixes the timeline length so progress maps 1:1 to the runway

  // whole-run layers: the rail draws, the photo columns drift against each other
  if (rail) tl.to(rail, { strokeDashoffset: 0, ease: "none", duration: total }, 0);
  cols.forEach((c, i) => tl.fromTo(c, { yPercent: i % 2 ? -18 : 0 }, { yPercent: i % 2 ? 0 : -18, ease: "none", duration: total }, 0));

  for (let i = 0; i < n - 1; i++) {
    const t = HOLD + i;
    const out = panes[i];
    const inn = panes[i + 1];
    const part = (sel: string) => inn.querySelectorAll(sel);
    // the words: the outgoing review lifts away, the next one builds up line by line
    tl.to(out, { autoAlpha: 0, y: -24, duration: 0.28, ease: "power2.in" }, t)
      .fromTo(inn, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: 0.01 }, t + 0.28)
      .fromTo(part("[data-rv-who]"), { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.3 }, t + 0.28)
      .fromTo(part("[data-rv-rating]"), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.25 }, t + 0.34)
      .fromTo(splits[i + 1].words, { opacity: 0.1, y: 8 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.008 }, t + 0.36)
      .fromTo(part("[data-rv-product]"), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.25 }, t + 0.55)
      // the media: the incoming shot opens vertically (clip, never a stretched image) while the frame eases onto it in step
      .to(shots[i], { autoAlpha: 0, scale: 0.98, duration: 0.35, ease: "power2.inOut" }, t + 0.12)
      .fromTo(shots[i + 1], { autoAlpha: 0, scale: 1.03, clipPath: SHOT_IN }, { autoAlpha: 1, scale: 1, clipPath: SHOT_OPEN, duration: 0.5, ease: "power2.inOut" }, t + 0.28);
    if (focus) tl.fromTo(focus, { scaleX: 1.015, scaleY: 1.05, opacity: 0.35 }, { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.5, ease: "power2.inOut", immediateRender: false }, t + 0.28);
    if (asides[i + 1]) tl.to(asides[i], { autoAlpha: 0, y: -12, duration: 0.25, ease: "power2.in" }, t + 0.08).fromTo(asides[i + 1], { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.35 }, t + 0.3);
    // progress: odometer, stepper, segments
    if (strip) tl.to(strip, { yPercent: (-100 * (i + 1)) / n, duration: 0.5, ease: "power2.inOut" }, t + 0.25);
    if (marker && rows[i + 1]) tl.to(marker, { y: () => rows[i + 1].offsetTop - rows[0].offsetTop, duration: 0.5, ease: "power2.inOut" }, t + 0.25);
    if (rows[i + 1]) tl.to(rows[i], { opacity: 0.42, duration: 0.3 }, t + 0.25).to(rows[i + 1], { opacity: 1, duration: 0.3 }, t + 0.35);
    if (segs[i + 1]) tl.fromTo(segs[i + 1], { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power2.inOut", immediateRender: false }, t + 0.25);
  }

  // active review (for assistive tech, the stepper state and video playback): changes only at step midpoints
  let active = -1;
  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    panes.forEach((p, k) => p.setAttribute("aria-hidden", String(k !== i)));
    rows.forEach((r, k) => {
      const b = r.querySelector("button");
      if (k === i) b?.setAttribute("aria-current", "step");
      else b?.removeAttribute("aria-current");
    });
    ctl.sync();
  };
  let onScreen = false;
  ctl.sync = () =>
    videos.forEach((v) => {
      if (onScreen && !ctl.paused && v.closest("[data-rv-shot]") === shots[active]) void v.play().catch(() => {});
      else v.pause();
    });
  const seen = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    ctl.sync();
  }, { rootMargin: "-15% 0px" });
  seen.observe(root);
  setActive(0);

  const st = ScrollTrigger.create({
    trigger: root,
    start: "top top",
    end: "bottom bottom",
    animation: tl,
    scrub: true,
    invalidateOnRefresh: true,
    onRefreshInit: runway,
    onRefresh: (self) => {
      graph?.layout();
      graph?.draw(self.progress * total - HOLD);
    },
    onUpdate: (self) => {
      const at = self.progress * total - HOLD;
      setActive(Math.min(n - 1, Math.max(0, Math.round(at))));
      graph?.draw(at);
    },
  });

  // stepper clicks scroll to the moment review i is fully in place
  const go = (i: number) => {
    const at = i === 0 ? 0 : (HOLD + i) / total; // step i-1 -> i ends at HOLD + i
    scrollToTarget(st.start + (st.end - st.start) * at, { duration: 0.9 });
  };
  const handlers = rows.map((r, i) => {
    const h = () => go(i);
    r.querySelector("button")?.addEventListener("click", h);
    graph?.nodes[i].addEventListener("click", h);
    return h;
  });

  return () => {
    rows.forEach((r, i) => {
      r.querySelector("button")?.removeEventListener("click", handlers[i]);
      graph?.nodes[i].removeEventListener("click", handlers[i]);
    });
    seen.disconnect();
    ctl.sync = () => {};
    splits.forEach((s) => s.revert());
    videos.forEach((v) => v.pause());
    root.style.height = "";
  };
}

/**
 * The graph beside the stepper (desktop stage only). Node i is level with row i, so the line always runs downwards from
 * story to story; `draw` takes the story position (0 = first step in place) and moves in the same part of each step as
 * the stepper's marker.
 */
function buildGraph(root: HTMLElement, rows: HTMLElement[]) {
  const svg = root.querySelector<SVGSVGElement>("[data-rv-graph]");
  if (!svg || !rows.length) return null;
  const nodes = [...svg.querySelectorAll<SVGGElement>("[data-rv-node]")];
  const line = svg.querySelector<SVGPathElement>("[data-rv-graph-line]")!;
  const base = svg.querySelector<SVGPathElement>("[data-rv-graph-base]")!;
  const dot = svg.querySelector<SVGGElement>("[data-rv-dot]")!;
  const ease = gsap.parseEase("power2.inOut");
  let stops: number[] = []; // length of the line at each node

  const layout = () => {
    const box = svg.getBoundingClientRect();
    const ends = rows.map((r) => r.querySelector("button > span:last-child")!.getBoundingClientRect().right - box.left);
    const from = Math.max(...ends) + 34;
    const width = box.width - 18 - from;
    svg.style.display = width < 70 ? "none" : "";
    stops = [];
    let d = "";
    let px = 0;
    let py = 0;
    rows.forEach((r, i) => {
      const x = from + width * GRAPH_X[i % GRAPH_X.length];
      const y = r.offsetTop + r.offsetHeight / 2;
      const mid = (py + y) / 2;
      d += i ? ` C ${px} ${mid} ${x} ${mid} ${x} ${y}` : `M ${x} ${y}`;
      line.setAttribute("d", d);
      stops.push(i ? line.getTotalLength() : 0);
      nodes[i].querySelectorAll("circle").forEach((c) => {
        c.setAttribute("cx", String(x));
        c.setAttribute("cy", String(y));
      });
      const l = nodes[i].querySelector("line")!;
      Object.entries({ x1: ends[i] + 12, x2: Math.max(ends[i] + 12, x - 12), y1: y, y2: y }).forEach(([k, v]) => l.setAttribute(k, String(v)));
      [px, py] = [x, y];
    });
    base.setAttribute("d", d);
    const len = stops[stops.length - 1] || 1;
    line.setAttribute("stroke-dasharray", `${len} ${len}`);
  };

  const draw = (at: number) => {
    if (!stops.length) return;
    const last = stops.length - 1;
    const p = Math.min(last, Math.max(0, at));
    const i = Math.min(last, Math.floor(p));
    const t = ease(Math.min(1, Math.max(0, (p - i - 0.25) / 0.5)));
    const len = stops[i] + ((stops[i + 1] ?? stops[i]) - stops[i]) * t;
    line.setAttribute("stroke-dashoffset", String((stops[last] || 1) - len));
    const c = line.getPointAtLength(len);
    dot.setAttribute("transform", `translate(${c.x} ${c.y})`);
    nodes.forEach((g, k) => g.toggleAttribute("data-on", len >= stops[k] - 1));
  };

  return { nodes, layout, draw };
}

function StatsLine({ stats, mode }: { stats: ShowcaseStats; mode: Showcase["mode"] }) {
  if (mode === "placeholder") return <p className="mt-3 font-display text-[13px] font-medium text-cream/55">Preview layout · our films, and no customer reviews published yet</p>;
  if (mode === "films") return <p className="mt-3 font-display text-[13px] font-medium text-cream/75">Short films by Velora Valley</p>;
  if (!stats.published) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-display text-[13px] font-medium text-cream/75">
      <span>
        <span className="font-mono text-gold-light">{pad(stats.published)}</span> published {stats.published === 1 ? "review" : "reviews"}
      </span>
      {stats.average !== undefined && (
        <span>
          <span className="font-mono text-gold-light">{stats.average.toFixed(1)}</span> / 5 average from {stats.rated} {stats.rated === 1 ? "rating" : "ratings"}
        </span>
      )}
    </p>
  );
}

/** The words of one step. `onToggleFilm` is given where the film beside them plays by itself (the two scrubbed stages). */
function ReviewBody({ r, compact, stage, paused, onToggleFilm }: { r: ShowcaseReview; compact?: boolean; stage?: boolean; paused?: boolean; onToggleFilm?: () => void }) {
  const film = r.kind === "film";
  const Quote = film ? "p" : "blockquote"; // a film's description is nobody's quotation
  return (
    <div className="flex flex-col">
      <div data-rv-who className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className={cn("font-display font-semibold leading-none tracking-[-0.015em]", compact ? "text-[24px]" : "text-[clamp(1.6rem,2.2vw,2.2rem)]")}>{r.name}</p>
        {r.location && <span className="font-display text-[13px] font-medium text-cream/70">{r.location}</span>}
        {r.verified && <span className="rv-label rounded-full border border-leaf-light/60 px-2.5 py-0.5 text-leaf-light">Verified purchase</span>}
        {film && <span className="rv-label rounded-full border border-gold-light/60 px-2.5 py-0.5 text-gold-light">Velora Valley film</span>}
        {r.kind === "placeholder" && (
          <span className="rv-label rounded-full border border-dashed border-gold-light/70 px-2.5 py-0.5 text-gold-light">Placeholder · not a customer review</span>
        )}
      </div>
      <div data-rv-rating className="mt-3 min-h-[16px]">
        {film ? (
          <span className="font-display text-[12px] font-medium text-cream/60">Running time {r.duration}</span>
        ) : r.rating ? (
          <Stars n={r.rating} className="text-gold-light" />
        ) : (
          <span className="font-display text-[12px] font-medium text-cream/50">{r.kind === "placeholder" ? "No rating (placeholder)" : "No rating given"}</span>
        )}
      </div>
      <Quote
        data-rv-quote
        className={cn("serif-quote mt-3 text-cream", compact ? "text-[19px] leading-snug" : "text-[clamp(1.15rem,min(1.7vw,3vh),1.8rem)] leading-[1.3]")}
      >
        {film ? r.quote : <>&ldquo;{r.quote}&rdquo;</>}
      </Quote>
      {film && r.link && (
        <div data-rv-product className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-display text-[14px] font-medium text-cream/75">
          <Link href={r.link.href} className="link-underline font-semibold text-gold-light">
            {r.link.label}
          </Link>
          {onToggleFilm && (
            <button type="button" onClick={onToggleFilm} className="-my-1 flex min-h-[40px] items-center gap-2 rounded-full border border-cream/25 px-4 transition-colors hover:border-gold-light hover:text-cream">
              <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 fill-current" aria-hidden>
                <path d={paused ? "M2 0l9 6-9 6z" : "M1 0h3.5v12H1zM7.5 0H11v12H7.5z"} />
              </svg>
              {paused ? "Play film" : "Pause film"}
            </button>
          )}
        </div>
      )}
      {!film && (r.product || r.milestone) && (
        <p data-rv-product className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-[13px] font-medium text-cream/75">
          {r.product && (
            <span>
              On{" "}
              <Link href={r.product.href} className="link-underline font-semibold text-gold-light" tabIndex={compact && !stage ? undefined : -1}>
                {r.product.name}
              </Link>
            </span>
          )}
          {r.milestone && <span className="font-normal text-cream/55">· {r.milestone}</span>}
        </p>
      )}
    </div>
  );
}

/** Top-right card: where this story sits in the run, the customer's milestone and their own rating (if given). */
function MilestoneCard({ r, index, n }: { r: ShowcaseReview; index: number; n: number }) {
  return (
    <div className="absolute -right-[clamp(2.5rem,5vw,5rem)] top-[9%] w-[clamp(10.5rem,13vw,13rem)] rounded-[12px] border border-cream/15 bg-forest-deep/90 p-4 shadow-[inset_3px_0_0_rgba(244,203,77,0.75),0_20px_50px_-20px_rgba(0,0,0,0.6)]">
      <p className="rv-label text-cream/55">
        Story <span className="font-mono font-medium tracking-[0.08em] text-gold-light/90">{pad(index + 1)} / {pad(n)}</span>
      </p>
      <p className="rv-label mt-2 text-cream/55">{r.kind === "film" ? "On film" : "Milestone"}</p>
      <p className={cn("mt-1 font-display text-[19px] font-semibold leading-[1.1] tracking-[-0.01em]", r.kind === "placeholder" ? "text-gold-light/80" : "text-cream")}>{r.milestone ?? r.theme}</p>
      <div className="mt-3 border-t border-cream/15 pt-3">{r.kind === "film" ? <span className="font-display text-[12px] font-medium text-cream/60">Running time {r.duration}</span> : r.rating ? <Stars n={r.rating} className="text-gold-light" /> : <span className="font-display text-[12px] font-medium text-cream/50">No rating given</span>}</div>
    </div>
  );
}

/** Bottom-left card: the product the review is about, with its catalogue pack sizes and shelf life. */
function ProductCard({ p, low }: { p: NonNullable<ShowcaseReview["product"]>; low?: boolean }) {
  return (
    <div
      className={cn(
        "absolute -left-[clamp(2.5rem,5vw,5rem)] flex w-[clamp(14rem,19vw,17.5rem)] items-center gap-3 rounded-[12px] bg-cream p-3 pr-4 text-forest-deep shadow-[inset_0_3px_0_#e6ac16,0_24px_60px_-20px_rgba(0,0,0,0.65)]",
        low ? "bottom-0" : "bottom-[8%]", // lower over a film: clear of its burnt-in captions
      )}
    >
      {p.packshot && (
        <div className="relative h-[72px] w-[60px] shrink-0">
          <span data-deco aria-hidden className="absolute inset-x-[-4px] bottom-0 h-[30px] rounded-[50%] bg-sage" />
          <Image src={p.packshot} alt="" fill sizes="60px" className="object-contain" />
        </div>
      )}
      <div className="min-w-0">
        <p className="font-display text-[16px] font-semibold leading-[1.1] tracking-[-0.01em]">{p.name}</p>
        {p.packs.length > 0 && <p className="mt-1.5 font-display text-[12px] font-medium text-forest/80">Packs: {p.packs.join(" · ")}</p>}
        {p.shelfLife && <p className="mt-0.5 font-display text-[11.5px] text-forest/65">Shelf life: {p.shelfLife}</p>}
      </div>
    </div>
  );
}

function PlaceholderNote() {
  return (
    <p className="rounded-md border border-dashed border-gold-light/60 px-3 py-1.5 text-[11.5px] text-gold-light">
      Development preview: editorial placeholders, not customer reviews. Hidden in production.
    </p>
  );
}

/** Corner brackets of the spotlight frame. */
function Brackets() {
  // same size and position as before; heavier strokes with a soft gold glow
  const c = "absolute h-7 w-7 border-gold-light drop-shadow-[0_0_5px_rgba(244,203,77,0.35)]";
  return (
    <>
      <span className={cn(c, "left-0 top-0 rounded-tl-[3px] border-l-[3px] border-t-[3px]")} />
      <span className={cn(c, "right-0 top-0 rounded-tr-[3px] border-r-[3px] border-t-[3px]")} />
      <span className={cn(c, "bottom-0 left-0 rounded-bl-[3px] border-b-[3px] border-l-[3px]")} />
      <span className={cn(c, "bottom-0 right-0 rounded-br-[3px] border-b-[3px] border-r-[3px]")} />
      <span className="absolute inset-[4px] rounded-[8px] border border-cream/20" />
    </>
  );
}
