"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { visibleCategories as categories } from "@/data/categories";
import { gsap, ScrollTrigger, useGSAP, prefersReducedMotion } from "@/lib/gsap";
import { Frame } from "@/components/ui/Ornaments";
import { Roll } from "@/components/ui/Button";
import { IconArrowRight } from "@/components/ui/Icons";
import { cn } from "@/lib/format";

const TONE = { forest: "bg-forest", gold: "bg-gold", bark: "bg-bark", sage: "bg-sage-deep", butter: "bg-butter" } as const;

/**
 * The five product categories told as an editorial sequence.
 * Desktop: pinned section scrolling horizontally (the track travels faster than the page, keeping the section short).
 * Mobile/tablet: a swipeable row. Reduced motion on desktop: native horizontal scroll.
 */
export function CategoryStories({ counts }: { counts: Record<string, number> }) {
  const root = useRef<HTMLElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  // native horizontal scroll until (and unless) the pinned animation takes over
  const [pinned, setPinned] = useState(false);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        setPinned(true);
        const el = track.current!;
        const distance = () => el.scrollWidth - window.innerWidth;
        // vertical scroll spent on the horizontal journey (fraction of its distance)
        const length = () => distance() * 0.7;
        // Sticky, not pinned (no position:fixed toggling, no pin-spacer): the 100vh section sticks inside a wrapper that
        // is taller by the scroll length. Re-measured before every ScrollTrigger refresh (resize, late images).
        const sizeRunway = () => {
          if (wrap.current) wrap.current.style.height = `${window.innerHeight + length()}px`;
        };
        sizeRunway();
        ScrollTrigger.addEventListener("refreshInit", sizeRunway);
        const tween = gsap.to(el, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: { trigger: wrap.current, start: "top top", end: () => `+=${length()}`, scrub: true, invalidateOnRefresh: true },
        });
        // inner image drift + card float, tied to the horizontal tween
        gsap.utils.toArray<HTMLElement>("[data-story]").forEach((panel) => {
          const img = panel.querySelector("[data-story-img]");
          const card = panel.querySelector("[data-story-card]");
          gsap.fromTo(img, { xPercent: 8, scale: 1.12 }, { xPercent: -8, scale: 1.02, ease: "none", scrollTrigger: { trigger: panel, containerAnimation: tween, start: "left right", end: "right left", scrub: true } });
          gsap.fromTo(card, { y: 60, rotate: 3 }, { y: -30, rotate: -2, ease: "none", scrollTrigger: { trigger: panel, containerAnimation: tween, start: "left right", end: "right left", scrub: true } });
        });
        const bar = root.current!.querySelector("[data-story-progress]");
        gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: wrap.current, start: "top top", end: () => `+=${length()}`, scrub: true } });
        return () => {
          ScrollTrigger.removeEventListener("refreshInit", sizeRunway);
          if (wrap.current) wrap.current.style.height = "";
          setPinned(false);
        };
      });
      return () => mm.revert();
    },
    { scope: wrap },
  );

  return (
    <div ref={wrap} className="relative">
      <section ref={root} className={cn("relative bg-cream lg:sticky lg:top-0 lg:h-screen", pinned ? "overflow-hidden" : "overflow-hidden lg:overflow-x-auto")} aria-labelledby="stories-title">
        <div ref={track} className="flex flex-col gap-6 py-12 md:py-16 lg:h-full lg:w-max lg:flex-row lg:items-center lg:gap-0 lg:py-0 lg:pl-10">
          {/* intro panel */}
          <div className="container-site lg:w-[30vw] lg:max-w-none lg:px-0 lg:pr-[3vw]">
            <p className="script -rotate-3 text-[32px] text-leaf" data-reveal="fade">
              Our range
            </p>
            <h2 id="stories-title" className="text-display-lg" data-split="words">
              Five ways to taste the valley
            </h2>
            <p className="mt-3 max-w-[40ch] text-[14px] text-forest/80" data-reveal="up">
              From everyday dry fruits to festive gift boxes, here is everything Anantha Food Products makes, processes and packs under the Velora
              Valley name.
            </p>
            <p className="eyebrow mt-6 hidden items-center gap-3 text-forest/60 lg:flex">
              Scroll to explore <IconArrowRight width={16} className="animate-bob [animation-direction:alternate]" />
            </p>
          </div>

          {/* swipe row on small screens; on desktop the panels join the pinned track directly */}
          <div className="scrollbar-none flex snap-x snap-mandatory gap-4 overflow-x-auto overflow-y-hidden px-4 pb-4 pt-1 [scroll-padding-inline:16px] sm:px-6 sm:[scroll-padding-inline:24px] lg:contents">
            {categories.map((c, i) => (
              <article key={c.slug} data-story className="relative w-[78vw] max-w-[330px] shrink-0 snap-start lg:h-[68vh] lg:w-[30vw] lg:max-w-[460px] lg:pr-[2.5vw]">
                <div className="relative h-full">
                  <Link href={`/shop?category=${c.slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-[18px] bg-dough lg:aspect-auto lg:h-[62%] lg:w-full" aria-label={`Shop ${c.name}`}>
                    <div data-story-img className="absolute inset-0">
                      <Image src={c.image} alt="" fill sizes="(min-width: 1024px) 30vw, 78vw" className="object-cover transition-transform duration-[1400ms] ease-out-expo group-hover:scale-105" />
                    </div>
                    <span className={cn("absolute left-4 top-4 rounded-full px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em]", TONE[c.accent], c.accent === "forest" || c.accent === "bark" ? "text-cream" : "text-forest-deep")}>
                      {String(i + 1).padStart(2, "0")} / {String(categories.length).padStart(2, "0")}
                    </span>
                  </Link>
                  {c.cutout && (
                    <Image src={c.cutout} alt="" width={400} height={540} sizes="140px" className="pointer-events-none absolute -top-5 right-[6%] hidden w-[110px] rotate-6 drop-shadow-[0_24px_22px_rgba(18,30,10,.4)] lg:block xl:w-[130px]" />
                  )}
                  <div data-story-card className="relative z-10 -mt-10 ml-auto w-[92%] lg:absolute lg:bottom-[2%] lg:right-0 lg:mt-0 lg:w-[90%]">
                    <Frame tone={i % 2 ? "sage" : "light"} n={18} innerClassName="p-5">
                      <p className="eyebrow text-leaf">{counts[c.slug] ?? 0} products</p>
                      <h3 className="mt-1.5 text-[clamp(1.9rem,2.6vw,2.8rem)] leading-[0.88]">{c.name}</h3>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-forest/80">{c.blurb}</p>
                      <Link href={`/shop?category=${c.slug}`} className="btn btn-forest btn-sm mt-4">
                        <Roll>{`Shop ${c.short.toLowerCase()}`}</Roll>
                        <IconArrowRight width={16} />
                      </Link>
                    </Frame>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden w-[4vw] shrink-0 lg:block" aria-hidden />
        </div>
        <div className="absolute inset-x-10 bottom-8 hidden h-[3px] overflow-hidden rounded-full bg-forest/10 lg:block" aria-hidden>
          <div data-story-progress className="h-full origin-left bg-forest" />
        </div>
      </section>
    </div>
  );
}
