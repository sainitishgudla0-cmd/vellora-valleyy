"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductView } from "@/data/types";
import { ProductCard } from "@/components/product/ProductCard";
import { ButtonLink } from "@/components/ui/Button";
import { IconArrowLeft, IconArrowRight } from "@/components/ui/Icons";
import { cn } from "@/lib/format";

/** Forest "shop the valley" section: a scroll-snap product carousel; on phones, a grid two cards to a row. */
export function FeaturedCarousel({ products }: { products: ProductView[] }) {
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  // Runs on every horizontal scroll event: the progress bar is written straight to the DOM and React state changes only
  // when an end is reached or left, so the cards do not re-render while the row scrolls.
  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const start = el.scrollLeft < 8;
    const end = el.scrollLeft > max - 8;
    setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
    if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0.08, max > 0 ? el.scrollLeft / max : 0)})`;
  }, []);

  useEffect(() => {
    update();
    const el = track.current;
    el?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update]);

  const go = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-slide]");
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 320) + 20) * (window.innerWidth > 1024 ? 2 : 1), behavior: "smooth" });
  };

  return (
    <section className="grain relative overflow-hidden bg-forest text-cream" aria-labelledby="featured-title">
      <div className="edge-dash [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
      <div className="container-site relative pb-6 pt-12 md:pb-8 md:pt-16">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <h2 id="featured-title" className="text-display-xl" data-split="words">
              Shop the valley
            </h2>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <p className="max-w-[44ch] text-[14px] text-cream/80" data-reveal="up">
                Cashews, almonds, pistachios and raisins; Safawi and Kimia dates; seeds, chocolates and more — packed by Anantha Food Products
                in Anantapur.
              </p>
              <div data-reveal="up" data-delay="0.1">
                <ButtonLink href="/shop">Shop all products</ButtonLink>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-6 max-md:hidden">
            <p className="script hidden -rotate-6 text-[30px] leading-[0.9] text-gold-light xl:block">
              A taste of
              <br />
              the valley
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => go(-1)}
                disabled={edge.start}
                aria-label="Previous products"
                className="flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-cream/50 transition-all duration-300 hover:bg-cream hover:text-forest disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-cream"
              >
                <IconArrowLeft />
              </button>
              <button
                onClick={() => go(1)}
                disabled={edge.end}
                aria-label="Next products"
                className="flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-cream/50 transition-all duration-300 hover:bg-cream hover:text-forest disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-cream"
              >
                <IconArrowRight />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        ref={track}
        className="scrollbar-none relative grid grid-cols-2 gap-x-3 gap-y-4 px-4 pb-12 pt-4 sm:px-6 md:flex md:snap-x md:snap-mandatory md:gap-5 md:overflow-x-auto md:overflow-y-hidden md:pb-6 lg:px-10 md:[scroll-padding-inline:24px] lg:[scroll-padding-inline:40px]"
        data-scroll-x
        aria-label="Featured products"
        tabIndex={0}
      >
        {products.map((p, i) => (
          <div
            key={p.id}
            data-slide
            className={cn(
              "md:w-[44vw] md:max-w-[330px] md:shrink-0 md:snap-start lg:w-[24vw]",
              i === products.length - 1 && products.length % 2 === 1 && "max-md:col-span-2 max-md:mx-auto max-md:w-[calc(50%-0.375rem)]",
            )}
            data-reveal="up"
            data-delay={String(Math.min(i, 4) * 0.06)}
          >
            <div style={{ rotate: `${[-1.2, 0.8, -0.5, 1.1, -0.9][i % 5]}deg` }} className="h-full transition-[rotate] duration-700 hover:[rotate:0deg]">
              <ProductCard product={p} tone="sage" sizes="330px" />
            </div>
          </div>
        ))}
        <div className="w-px shrink-0 max-md:hidden" aria-hidden />
      </div>

      <div className="container-site relative pb-12 max-md:hidden md:pb-16">
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-cream/15">
          <div ref={bar} className="h-full origin-left rounded-full bg-gold transition-transform duration-300" style={{ transform: "scaleX(0.08)" }} />
        </div>
      </div>

      <div className="pointer-events-none absolute -bottom-20 -left-16 hidden h-[260px] w-[260px] lg:block" aria-hidden>
        <div className="h-full w-full rounded-full border-[3px] border-dashed border-gold/50 p-4">
          <div className={cn("relative h-full w-full overflow-hidden rounded-full")}>
            <Image src="/images/products/premium-cashews/lifestyle.webp" alt="" fill sizes="260px" className="object-cover" />
          </div>
        </div>
      </div>
      <div className="edge-dash absolute inset-x-0 bottom-0 [--c:theme(colors.cream.DEFAULT)]" aria-hidden />
    </section>
  );
}
