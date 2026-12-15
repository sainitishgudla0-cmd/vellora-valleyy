"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap, ScrollTrigger, prefersReducedMotion } from "@/lib/gsap";

let lenis: Lenis | null = null;
export const getLenis = () => lenis;

/** Smooth-scroll to a page position (px) or element (its CSS scroll-margin is honoured); native scrolling without Lenis. */
export function scrollToTarget(target: number | HTMLElement, opts: { duration?: number } = {}) {
  if (lenis) return lenis.scrollTo(target, { duration: opts.duration ?? 1.1 });
  const behavior = prefersReducedMotion() ? "auto" : "smooth";
  if (typeof target === "number") window.scrollTo({ top: target, behavior });
  else target.scrollIntoView({ behavior, block: "start" });
}

const positionKey = () => `vv-scroll:${location.pathname}${location.search}`;

/**
 * A reload or a back/forward load returns the visitor to where they were. The browser's own restoration cannot: it
 * runs before the sticky scenes have set their runway heights (the page is shorter then), so it clamped to the wrong
 * place, and the route-change reset sent every reload to the top. Positions are kept per path in sessionStorage.
 */
function restorePosition() {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!nav || (nav.type !== "reload" && nav.type !== "back_forward") || location.hash) return;
  let y = 0;
  try {
    y = Number(sessionStorage.getItem(positionKey())) || 0;
  } catch {
    return;
  }
  if (y <= 0) return;
  const go = () =>
    requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
    });
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

/**
 * The page's single scroll controller: Lenis, stepped by GSAP's ticker (no second requestAnimationFrame loop) and feeding
 * ScrollTrigger on every scroll so scrubbed and sticky sections read the same position Lenis renders.
 *
 * Interpolation is frame-rate independent lerp (0.12 per 60 fps frame): a wheel notch starts moving on the next frame and
 * settles in ~0.3 s. The previous duration-based easing (1.15 s per notch) made every wheel tick trail the hand.
 * Touch keeps native momentum (syncTouch off): phones already scroll smoothly and lerping touch input feels laggy.
 */
export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    // Phones resize the viewport when the address bar shows or hides; re-measuring every trigger then makes pinned and
    // scrubbed sections jump. Width changes and real resizes still refresh.
    ScrollTrigger.config({ ignoreMobileResize: true });
    // development only: lets the browser motion probes read triggers and timelines (removed from production builds)
    if (process.env.NODE_ENV === "development") (window as unknown as { __vvMotion?: object }).__vvMotion = { gsap, ScrollTrigger, getLenis };
    if (prefersReducedMotion()) return;
    lenis = new Lenis({
      lerp: 0.12,
      wheelMultiplier: 1,
      smoothWheel: true,
      syncTouch: false,
      anchors: true,
      autoRaf: false,
      // Horizontal tracks (data-scroll-x) keep native sideways scrolling for trackpad swipes, while vertical wheel input
      // over them still scrolls the page. (They used to opt out of Lenis wheel handling entirely, which dropped every wheel event
      // over the product row: the page stopped whenever the pointer crossed it.)
      virtualScroll: ({ event, deltaX, deltaY }) =>
        !(event instanceof WheelEvent && Math.abs(deltaX) > Math.abs(deltaY) && (event.target as Element | null)?.closest?.("[data-scroll-x]")),
    });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis?.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis?.destroy();
      lenis = null;
    };
  }, []);

  // remember the position when the document is left (reload, close, external link) so a reload can return to it
  useEffect(() => {
    // through ScrollTrigger: it re-applies its own remembered mode after every refresh, so setting history directly was
    // undone ("auto" came back and the browser restored a stale offset on reload)
    ScrollTrigger.clearScrollMemory("manual");
    const save = () => {
      try {
        sessionStorage.setItem(positionKey(), String(Math.round(window.scrollY)));
      } catch {
        /* storage unavailable */
      }
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, []);

  // first mount: restore after a reload; later route changes: start the new page at the top. (Compared by path, so
  // React's development double-mount does not count as a route change.)
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    if (lastPath.current === null) {
      lastPath.current = pathname;
      restorePosition();
      return;
    }
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (window.location.hash) return;
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
