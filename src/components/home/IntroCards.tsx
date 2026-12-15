"use client";
import { useRef } from "react";
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/gsap";
import { getLenis } from "@/components/motion/SmoothScroll";
import { errorName, log } from "@/lib/log";
import { introAlreadySeen, markIntroDone, markIntroPlayed, resetIntro, setIntroPlaying } from "./intro";
import type { CoinScene } from "./coin-scene";
import { COIN_PRODUCTS, coinImageUrl } from "./coin-products";
import { packCutout } from "./packs";
import type { HeroPackSpot } from "./valley-finale";

/**
 * Homepage preloader: a 3D, physics-based falling stack of Velora Valley coins.
 *
 * Real 3D coins (Three.js, with thickness, reeded metal edges and printed faces) fall from above the screen under
 * rigid-body physics (Rapier): gravity, collisions, spin, bounce and friction. They pile up irregularly on a softly
 * shadowed table. The last coin carries the official VV symbol (the brand mark asset, never redrawn) and lands on top.
 *
 * Once the pile is still, the VV coin presents itself while the camera pushes in a little. Then the floor goes: the
 * coins are released from the top of the pile down, each with its own push and tumble, and cascade out of the frame
 * downwards and away from the camera, the VV coin last. The cream table fades as they go, revealing the homepage
 * underneath, whose headline and packs make their entrance. One GSAP timeline coordinates the camera, the cascade and
 * the reveal.
 *
 * Plays on every fresh page load (a refresh replays it in full); a client-side return to the homepage within the same
 * page load does not. The 3D engine is fetched as soon as this module loads and cached by the browser across reloads.
 *
 * It never blocks the page:
 * - the scene must be ready within LOAD_LIMIT ms, or the page is handed over at once;
 * - once started, a watchdog ends it within RUN_LIMIT ms of visible time;
 * - an engine or GPU failure hands over at once (logged, never silent);
 * - without WebGL, with reduced motion, or with data saver / a 2G connection, there is no intro (nothing is fetched);
 * - any scroll, key or Skip ends it at once.
 */
const LOAD_LIMIT = 4000;
const RUN_LIMIT = 10000;
const HERO_LIMIT = 1200;
const MARKS = { forest: "/images/brand/mark-forest.png", cream: "/images/brand/mark-cream.png" };

/**
 * How the intro ends (ADR 0030):
 * - "valley": the pile is found on a granite slab in a grass field, the VV coin's impact bursts it across the stone
 *   and the packs, and the camera travels into the hero's own framing (valley-finale.ts);
 * - "cascade": the original exit, the coins cascading out of the frame as the cream table fades (also the fallback
 *   whenever the valley cannot be built or the hero's packs cannot be found).
 */
const FINALE: "valley" | "cascade" = "valley";

/** finale clock (s after the VV coin's presentation ends), shared with valley-finale.ts's VALLEY timings */
const VALLEY_HANDOVER = 1.75; // the hero starts its entrance (under the valley)
const VALLEY_DISSOLVE = 2.9; // the valley dissolves into the hero
const VALLEY_DISSOLVE_FOR = 0.7;

/** the hero's packs (slugs), in its own order */
function heroPackSlugs() {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-hero-stage] [data-pack] a[href^='/product/']")).map((a) =>
    (a.getAttribute("href") ?? "").slice("/product/".length),
  );
}

/** where the hero shows its packs right now (their final layout boxes, whatever their entrance state) */
function heroPackSpots(): HeroPackSpot[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-hero-stage] [data-pack]")).flatMap((el) => {
    const a = el.querySelector<HTMLAnchorElement>("a[href^='/product/']");
    const r = el.getBoundingClientRect();
    if (!a || r.width < 2 || r.height < 2) return [];
    const rotate = parseFloat(getComputedStyle(a).rotate) || 0;
    return [{ slug: (a.getAttribute("href") ?? "").slice("/product/".length), left: r.left, top: r.top, width: r.width, height: r.height, rotate }];
  });
}

/** Data saver on, or a 2G connection: the 3D engine is a large download, so the page comes first */
function constrainedNetwork() {
  const nav = (typeof navigator !== "undefined" ? navigator : undefined) as (Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }) | undefined;
  const n = nav?.connection;
  return !!n && (n.saveData === true || /^(slow-2g|2g)$/.test(n.effectiveType ?? ""));
}

// Fetch (and start compiling) the 3D engine the moment this module loads, in parallel with hydration. The browser
// caches the chunk, so a refresh does not download it again.
const scenePreload =
  typeof window !== "undefined" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && !constrainedNetwork()
    ? import("./coin-scene")
    : null;
scenePreload?.catch(() => {});

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** the hero's own pictures (the plate and the packs) are decoded, or `ms` has passed: not the whole site's assets */
function heroReady(ms: number) {
  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("[data-hero-scene] img"));
  const decoded = Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
  return Promise.race([decoded, new Promise((r) => setTimeout(r, ms))]);
}

export function IntroCards() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = root.current!;
      const html = document.documentElement;
      // skipped: reduced motion, already played in this page load (a client-side return to the homepage), scripts
      // arrived after the bail-out limit, no WebGL, or data saver / 2G (the page is already showing)
      if (prefersReducedMotion() || introAlreadySeen() || html.classList.contains("intro-bail") || constrainedNetwork() || !webglAvailable()) {
        markIntroPlayed();
        el.style.display = "none";
        return;
      }
      el.style.display = "";
      el.setAttribute("data-intro-live", "");
      // the sequence's phase, for tests and debugging: loading, dropping, holding, revealing
      const phase = (p: string) => el.setAttribute("data-intro-phase", p);
      phase("loading");
      setIntroPlaying();

      // hold the page still, at the top, underneath
      const prevOverflow = html.style.overflow;
      html.style.overflow = "hidden";
      // (scroll restoration is SmoothScroll's: always manual)
      window.scrollTo(0, 0);
      // Lenis may mount after us: stop it now and again when the sequence starts
      const lockLenis = requestAnimationFrame(() => getLenis()?.stop());
      // the hero's pictures, in parallel with the coins
      const heroPictures = heroReady(HERO_LIMIT);

      // the hero waits for this hand-over: announce it exactly once, whatever path ends the intro
      let announced = false;
      const announce = () => {
        if (announced) return;
        announced = true;
        markIntroDone();
      };

      // the page is the visitor's again (scroll unlocked, overlay no longer catches input) while the overlay fades out
      const release = () => {
        html.style.overflow = prevOverflow;
        getLenis()?.start();
        el.style.pointerEvents = "none";
      };

      const q = gsap.utils.selector(el);
      // a fresh canvas per run (a disposed scene loses its WebGL context for good, so a canvas is never reused)
      const view = document.createElement("canvas");
      view.className = "absolute inset-0 h-full w-full";
      view.setAttribute("aria-hidden", "true");
      (q("[data-intro-stage]")[0] as HTMLElement).append(view);
      const ground = q("[data-intro-bg]")[0] as HTMLElement;
      const chrome = q("[data-intro-chrome]");
      const counter = q("[data-intro-count]")[0] as HTMLElement;
      const bar = q("[data-intro-progress]")[0] as HTMLElement;

      let scene: CoinScene | null = null;
      let finale: gsap.core.Timeline | null = null;
      let finished = false;
      let started = false;
      let alive = true;
      let skipping = false;
      let watchdog: number | undefined;
      const shown = { v: 0 };

      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(watchdog);
        window.clearTimeout(loadLimit);
        finale?.kill();
        gsap.killTweensOf(shown);
        html.style.overflow = prevOverflow;
        getLenis()?.start();
        el.style.display = "none";
        el.style.pointerEvents = "";
        el.removeAttribute("data-intro-live");
        scene?.dispose();
        scene = null;
        view.remove();
      };

      // skipping hands the page back at once and fades the overlay out
      const skip = () => {
        if (finished || skipping) return;
        skipping = true;
        markIntroPlayed();
        finale?.kill();
        announce();
        release();
        gsap.to(el, { autoAlpha: 0, duration: 0.4, ease: "power2.out", onComplete: finish, overwrite: true });
      };

      // the scene must be ready within LOAD_LIMIT, or the page is handed over at once
      const loadLimit = window.setTimeout(() => {
        if (!started && alive) {
          log.warn("intro.scene_timeout", { reasonCode: "load_limit" });
          skip();
        }
      }, LOAD_LIMIT);

      // the loading count and line follow the coins as they drop
      const setProgress = (p: number) => {
        gsap.to(shown, {
          v: p * 100,
          duration: 0.35,
          ease: "power2.out",
          overwrite: true,
          onUpdate: () => {
            counter.textContent = String(Math.round(shown.v)).padStart(2, "0");
            gsap.set(bar, { scaleX: shown.v / 100 });
          },
        });
      };

      const skipBtn = q("[data-intro-skip]")[0] as HTMLButtonElement;
      skipBtn.addEventListener("click", skip);
      // the visitor wants the page: any attempt to scroll (wheel, touch, scrolling keys) or Escape ends the intro at once
      const SCROLL_KEYS = new Set(["Escape", " ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "End", "Home"]);
      const onKey = (e: KeyboardEvent) => SCROLL_KEYS.has(e.key) && skip();
      const onIntent = () => skip();
      window.addEventListener("keydown", onKey);
      window.addEventListener("wheel", onIntent, { passive: true });
      window.addEventListener("touchmove", onIntent, { passive: true });

      // Never stuck: once started, the whole sequence must end within RUN_LIMIT. Counted in visible time only, because
      // browsers pause animation frames in a background tab.
      let runLeft = RUN_LIMIT;
      let armedAt = 0;
      const arm = () => {
        window.clearTimeout(watchdog);
        if (finished || !started) return;
        if (document.visibilityState !== "visible") {
          if (armedAt) runLeft -= performance.now() - armedAt;
          armedAt = 0;
          return;
        }
        armedAt = performance.now();
        watchdog = window.setTimeout(() => {
          log.warn("intro.watchdog", { reasonCode: "run_limit" });
          skip();
        }, Math.max(500, runLeft));
      };
      const onVisibility = () => arm();
      document.addEventListener("visibilitychange", onVisibility);

      // The finale, one timeline: the VV coin presents itself under a subtle push-in, then the floor goes and the coins
      // cascade out of the frame (top of the pile first, each released at its own moment; the VV coin last) while the
      // cream table fades and the homepage makes its entrance underneath.
      const reveal = () => {
        if (!scene || finished || skipping) return;
        const s = scene;
        const focus = { p: 0 };
        const exit = { p: 0 };
        const EXIT_AT = 1.05;
        phase("holding");
        const tl = gsap.timeline({ onComplete: finish });
        finale = tl;
        const spots = FINALE === "valley" && s.hasValley ? heroPackSpots() : [];
        if (spots.length) {
          // the valley: same presentation of the VV coin, then the impact, the burst and the camera's way into the hero
          tl.to(chrome, { autoAlpha: 0, duration: 0.5, ease: "power2.out" }, 0)
            .to(focus, { p: 1, duration: 0.95, ease: "none", onUpdate: () => s.setFocus(focus.p) }, 0)
            .call(
              () => {
                phase("revealing");
                s.startValley(heroPackSpots());
              },
              [],
              EXIT_AT,
            )
            // the valley's sky covers the cream table by now
            .set(ground, { autoAlpha: 0 }, EXIT_AT + 0.3)
            // the hero makes its entrance underneath while the camera travels to its framing
            .call(announce, [], EXIT_AT + VALLEY_HANDOVER)
            .call(release, [], EXIT_AT + VALLEY_HANDOVER)
            .to(view, { autoAlpha: 0, duration: VALLEY_DISSOLVE_FOR, ease: "power1.inOut" }, EXIT_AT + VALLEY_DISSOLVE);
          return;
        }
        tl.to(chrome, { autoAlpha: 0, duration: 0.5, ease: "power2.out" }, 0)
          .to(focus, { p: 1, duration: 0.95, ease: "none", onUpdate: () => s.setFocus(focus.p) }, 0)
          .call(
            () => {
              phase("revealing");
              const order = s.beginExit();
              // staggered releases: quick from the top of the pile down, the VV coin a beat after the rest
              order.forEach((id, i) => {
                const lastOne = i === order.length - 1;
                gsap.delayedCall(lastOne ? 0.42 : i * 0.03 + Math.random() * 0.02, () => {
                  if (!finished) s.release(id);
                });
              });
            },
            [],
            EXIT_AT,
          )
          .to(exit, { p: 1, duration: 1.4, ease: "none", onUpdate: () => s.setExit(exit.p) }, EXIT_AT)
          // the table fades as the coins leave it: the homepage, underneath, arrives
          .to(ground, { autoAlpha: 0, duration: 0.9, ease: "power2.inOut" }, EXIT_AT + 0.25)
          .call(announce, [], EXIT_AT + 0.3)
          .call(release, [], EXIT_AT + 0.3)
          // the last coins are well out of the frame by now
          .to(view, { autoAlpha: 0, duration: 0.25, ease: "power1.in" }, EXIT_AT + 1.5);
      };

      // start once the scene is ready; the loading count shows life meanwhile
      const begin = () => {
        // (a skip before the scene was ready already ended it: never stop Lenis again after that)
        if (started || !alive || finished) return;
        started = true;
        window.clearTimeout(loadLimit);
        // (marked here, not above: React's dev double-mount runs this effect twice and the first pass must not count)
        markIntroPlayed();
        getLenis()?.stop();
        arm();
        phase("dropping");
        scene!
          .play(setProgress)
          .then(() => heroPictures)
          .then(reveal);
      };
      setProgress(0.06);

      const mobile = window.matchMedia("(max-width: 1023.98px), (pointer: coarse)").matches;
      (scenePreload ?? import("./coin-scene"))
        .then(({ createCoinScene }) =>
          createCoinScene(view, {
            mobile,
            marks: MARKS,
            font: getComputedStyle(skipBtn).fontFamily,
            products: COIN_PRODUCTS.map((p) => ({ src: coinImageUrl(p.src, mobile), fit: p.fit })),
            valleyPacks:
              FINALE === "valley"
                ? heroPackSlugs().map((slug) => ({ slug, src: `/_next/image?url=${encodeURIComponent(packCutout(slug))}&w=${mobile ? 384 : 640}&q=75` }))
                : undefined,
          }),
        )
        .then((s) => {
          if (!alive || finished || skipping) return s.dispose();
          scene = s;
          view.addEventListener("webglcontextlost", skip, { once: true });
          begin();
        })
        .catch((err: unknown) => {
          // the engine or the GPU failed: the page, at once (and say why, never silently)
          log.warn("intro.scene_unavailable", { errorName: errorName(err) });
          if (alive) skip();
        });

      return () => {
        alive = false;
        cancelAnimationFrame(lockLenis);
        window.clearTimeout(loadLimit);
        document.removeEventListener("visibilitychange", onVisibility);
        skipBtn.removeEventListener("click", skip);
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("wheel", onIntent);
        window.removeEventListener("touchmove", onIntent);
        view.removeEventListener("webglcontextlost", skip);
        finale?.kill();
        // no event here: the hero unmounts with us, or (dev double-mount) re-subscribes on the next pass
        if (!finished) resetIntro();
        finish();
      };
    },
    { scope: root },
  );

  return (
    <div ref={root} data-intro className="fixed inset-0 z-[120] overflow-hidden" aria-label="Velora Valley introduction">
      {/* the table: warm cream, a touch lighter where the pile stands */}
      <div data-intro-bg className="absolute inset-0 bg-cream bg-[radial-gradient(ellipse_70%_60%_at_50%_58%,#fbf8f1_0%,#f5efe4_60%,#efe6d4_100%)]" />

      {/* the 3D scene (transparent: the table above shows through, the floor only catches shadows) */}
      <div data-intro-stage aria-hidden className="absolute inset-0" />

      {/* top rail with the loading line */}
      <div data-intro-top data-intro-chrome className="pointer-events-none absolute inset-x-0 top-0 z-10 px-6 pt-7 lg:px-12">
        <div className="eyebrow grid grid-cols-3 items-center text-[11px] text-forest-deep lg:text-[13px]">
          <span>Velora Valley</span>
          <span className="text-center">( From the valley )</span>
          <span className="text-right">Anantha Food Products</span>
        </div>
        <div className="relative mt-4 h-[1.5px] bg-forest/15">
          <span data-intro-progress className="absolute inset-0 origin-left scale-x-0 bg-forest-deep" />
        </div>
      </div>

      {/* loading count */}
      <div
        data-intro-counter
        data-intro-chrome
        className="pointer-events-none absolute bottom-6 right-6 z-10 flex items-end gap-2 text-forest-deep lg:bottom-8 lg:right-12"
      >
        <span data-intro-count className="font-display text-[clamp(4.5rem,8.4vw,10rem)] font-extralight leading-[0.8] tabular-nums tracking-tight">
          00
        </span>
      </div>

      <button
        data-intro-skip
        data-intro-chrome
        type="button"
        className="eyebrow absolute bottom-7 left-6 z-10 rounded-full border-[1.5px] border-forest/25 px-4 py-2 text-[10.5px] text-forest transition-colors hover:border-forest hover:bg-forest hover:text-cream lg:bottom-9 lg:left-12"
      >
        Skip intro
      </button>
    </div>
  );
}
