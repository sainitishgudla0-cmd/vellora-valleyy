"use client";
import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "@/lib/gsap";

/**
 * Depth for the Harvest Valley: as the page scrolls, the far hills hold back and the headline sets behind the mountains;
 * on a mouse, the hills shift a few pixels with the pointer. Transforms only, on the plane wrappers (the CSS opening
 * owns the elements inside them), and nothing at all under reduced motion.
 */
export function HarvestMotion() {
  const mark = useRef<HTMLSpanElement>(null);
  useGSAP(() => {
    const hero = mark.current?.closest<HTMLElement>("[data-hero]");
    if (!hero || prefersReducedMotion()) return;
    const planes = gsap.utils.toArray<HTMLElement>("[data-depth]", hero).map((el) => ({ el, depth: Number(el.dataset.depth) }));

    const tl = gsap.timeline({ defaults: { ease: "none", duration: 1 }, scrollTrigger: { trigger: hero, start: "top top+=80", end: "bottom top", scrub: true, invalidateOnRefresh: true } });
    for (const { el, depth } of planes) tl.to(el, { y: () => hero.offsetHeight * 0.2 * depth }, 0);

    const mm = gsap.matchMedia();
    // on landscape screens the button sits under the slogan, so the two move as one; elsewhere it stays in the foreground
    mm.add("(min-aspect-ratio: 1/1)", () => {
      gsap.to("[data-hero-action]", { y: () => hero.offsetHeight * 0.2 * 1.1, ease: "none", scrollTrigger: { trigger: hero, start: "top top+=80", end: "bottom top", scrub: true, invalidateOnRefresh: true } });
    });
    mm.add("(hover: hover) and (pointer: fine)", () => {
      const to = planes.map(({ el, depth }) => ({ move: gsap.quickTo(el, "x", { duration: 1.1, ease: "power3.out" }), k: 4 + (1 - Math.min(1, depth)) * 14 }));
      const onMove = (e: PointerEvent) => {
        const u = e.clientX / window.innerWidth - 0.5;
        to.forEach(({ move, k }) => move(-u * k));
      };
      const reset = () => to.forEach(({ move }) => move(0));
      hero.addEventListener("pointermove", onMove, { passive: true });
      hero.addEventListener("pointerleave", reset);
      return () => {
        hero.removeEventListener("pointermove", onMove);
        hero.removeEventListener("pointerleave", reset);
      };
    });
    return () => mm.revert();
  });
  return <span ref={mark} hidden />;
}
