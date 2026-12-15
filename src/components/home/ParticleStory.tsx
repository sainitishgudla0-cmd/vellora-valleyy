"use client";
import Image from "next/image";
import { useRef, useState, type ComponentType, type SVGProps } from "react";
import { site } from "@/config/site";
import { gsap, ScrollTrigger, useGSAP, prefersReducedMotion } from "@/lib/gsap";
import { IconBadge, IconBox, IconCheck, IconCloche, IconFactory, IconHandshake, IconLeaf, IconShield, IconSprout } from "@/components/ui/Icons";
import { createParticleScene, smoothstep as smooth } from "./particles";
import { packCutout } from "./packs";
import { errorName, log } from "@/lib/log";
import { HERO_POUR_LINKED, glassPourWanted, heroSpill } from "./pour/bus";
import type { GlassPour } from "./pour/glass-pour";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type Feature = { icon: Icon; title: string; text: string };
type Featured = { slug: string; category: string; name: string; left: Feature[]; right: Feature[] };

/**
 * One product from each of the five categories. Left: what the pack itself says about the product (its printed claims).
 * Right: how to use it, from the catalogue.
 */
const FEATURED: Featured[] = [
  {
    slug: "premium-black-raisins",
    category: "Dry Fruits",
    name: "Premium Black Raisins",
    left: [
      { icon: IconSprout, title: "Rich in iron", text: "Black raisins, naturally rich in iron." },
      { icon: IconBadge, title: "Natural energy", text: "Naturally sweet bites for a quick lift." },
      { icon: IconShield, title: "Antioxidants", text: "A good source of antioxidants." },
    ],
    right: [
      { icon: IconCloche, title: "Festive sweets", text: "Stir into kheer and sheera." },
      { icon: IconLeaf, title: "Breakfast & salads", text: "Add to granola and salads." },
      { icon: IconBox, title: "Baking", text: "Bake into breads and cakes. 250g pouch." },
    ],
  },
  {
    slug: "premium-cashews",
    category: "Nuts",
    name: "Premium Cashews",
    left: [
      { icon: IconBadge, title: "Boosts energy", text: "A handful keeps you going between meals." },
      { icon: IconLeaf, title: "Low-carb friendly", text: "Ideal for a low-carb diet." },
      { icon: IconSprout, title: "Rich in fibre", text: "Whole cashews, rich in fibre." },
    ],
    right: [
      { icon: IconCheck, title: "Snack", text: "Straight from the pack." },
      { icon: IconCloche, title: "Festive cooking", text: "Garnish for kheer, halwa and payasam." },
      { icon: IconBox, title: "Rich gravies", text: "Grind into creamy gravies. 250g pouch." },
    ],
  },
  {
    slug: "roasted-super-seed-mix",
    category: "Seeds",
    name: "Roasted Super Seed Mix",
    left: [
      { icon: IconSprout, title: "Omega-3", text: "Roasted seeds with omega-3 fatty acids." },
      { icon: IconLeaf, title: "Plant-based protein", text: "Protein from flax, pumpkin, sunflower and more." },
      { icon: IconShield, title: "Dietary fibre", text: "Many seeds, one pouch, plenty of fibre." },
    ],
    right: [
      { icon: IconCloche, title: "Salads & curd", text: "Sprinkle over salads and curd." },
      { icon: IconCheck, title: "Breakfast", text: "Top poha, upma and oats." },
      { icon: IconBox, title: "By the spoonful", text: "A tasty, roasted snack. 200g pouch." },
    ],
  },
  {
    slug: "safawi-dates",
    category: "Dates",
    name: "Safawi Dates",
    left: [
      { icon: IconBadge, title: "Natural energy", text: "100% natural energy from Safawi dates." },
      { icon: IconShield, title: "High in antioxidants", text: "Dark, soft dates full of antioxidants." },
      { icon: IconLeaf, title: "No added sugar", text: "Sweet by nature, nothing added." },
    ],
    right: [
      { icon: IconHandshake, title: "For guests", text: "Serve to guests at home." },
      { icon: IconBox, title: "Festive gifting", text: "A 500g premium gift box." },
      { icon: IconCloche, title: "Platters", text: "Pair with nuts on a platter." },
    ],
  },
  {
    slug: "dates-chocolate",
    category: "Chocolates",
    name: "Dates Chocolate",
    left: [
      { icon: IconLeaf, title: "Dates inside", text: "Whole dates, dipped in chocolate." },
      { icon: IconBadge, title: "Delicately delicious", text: "A soft date centre in a smooth shell." },
      { icon: IconBox, title: "Window box", text: "See every piece through the 250g box." },
    ],
    right: [
      { icon: IconHandshake, title: "Festive gifting", text: "A gift for festivals and celebrations." },
      { icon: IconCloche, title: "After dinner", text: "Serve after dinner." },
      { icon: IconFactory, title: "Made in Anantapur", text: "By Anantha Food Products, Andhra Pradesh." },
    ],
  },
];

/** Seconds: particles assemble the pack, it holds, then folds back into the disc for the next one. */
const IN = 1.5;
const HOLD = 2;
const OUT = 0.8;
/** Shader progress: the disc, and fully assembled (photo shown). */
const DISC = 0.14;
const FORMED = 0.84;

/**
 * "Anatomy of a pack": the featured product stands in the centre, three things the pack says about it on the left,
 * three ways to use it on the right. Thousands of particles (one per pixel of the real cut-out) assemble the pack, the
 * sharp photo takes over, it holds for two seconds, then the particles fold back into a disc and assemble the next
 * category's pack. Only the product, the heading and the features change; the layout never moves.
 * Reduced motion: no particles and no automatic rotation; the dots switch the product.
 */
export function ParticleStory({ productCount, variantCount }: { productCount: number; variantCount: number }) {
  const root = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  const api = useRef<{ go(i: number): void; pause(p: boolean): void } | null>(null);

  useGSAP(
    () => {
      const el = root.current!;
      const q = gsap.utils.selector(el);
      const canvas = q("[data-ps-canvas]")[0] as HTMLCanvasElement;
      const productBox = q("[data-ps-product]")[0] as HTMLElement;
      const photos = q("[data-ps-photo]") as HTMLElement[];
      const infos = FEATURED.map((_, i) => q(`[data-ps-info='${i}']`) as HTMLElement[]);
      const dots = q("[data-ps-dot]") as HTMLElement[];
      const reduced = prefersReducedMotion();
      let idx = 0;

      const markDots = (i: number) => dots.forEach((d, j) => d.setAttribute("aria-current", j === i ? "true" : "false"));
      const showInfo = (i: number, instant = false) => {
        FEATURED.forEach((_, j) => {
          if (j === i)
            gsap.fromTo(
              infos[j],
              { autoAlpha: 0, y: instant ? 0 : 10 },
              { autoAlpha: 1, y: 0, duration: instant ? 0 : 0.6, ease: "power3.out", stagger: 0.04 },
            );
          else gsap.to(infos[j], { autoAlpha: 0, duration: instant ? 0 : 0.3, ease: "power1.out" });
        });
        markDots(i);
      };

      // the sharp photo of the current pack, synced to the particles' hand-over
      let lastReveal = -1;
      const onFrame = (p: number) => {
        const r = Math.round(smooth(0.64, 0.8, p) * 1000) / 1000;
        if (r === lastReveal) return;
        lastReveal = r;
        photos.forEach((ph, j) => (ph.style.opacity = j === idx ? String(r) : "0"));
      };

      // the glass pour (ADR 0033): the glass replaces the pack in the centre and the hero's pieces fall into it; the
      // heading and the features keep their rotation. Without it (reduced motion, no WebGL, data saver, or a failure),
      // the particle pack as before.
      const startGlass = (fallback: () => () => void) => {
        let gone = false;
        let cleanup: (() => void) | null = null;
        const shadow = q("[data-ps-shadow]")[0] as HTMLElement | undefined;
        photos.forEach((ph) => (ph.style.opacity = "0"));
        if (shadow) shadow.style.opacity = "0";
        showInfo(0, true);

        let userPaused = false;
        let inView = false;
        let timer: gsap.core.Tween | null = null;
        const schedule = () => {
          timer?.kill();
          timer = gsap.delayedCall(IN + HOLD + OUT, () => next((idx + 1) % FEATURED.length));
          if (userPaused || !inView) timer.pause();
        };
        const next = (i: number) => {
          idx = i;
          showInfo(i);
          schedule();
        };
        const st = ScrollTrigger.create({
          trigger: el,
          start: "top 75%",
          end: "bottom 25%",
          onToggle: (s) => {
            inView = s.isActive;
            if (inView && !userPaused) timer?.resume();
            else timer?.pause();
          },
        });
        inView = st.isActive;
        schedule();
        api.current = {
          go(i) {
            if (i !== idx) next(i);
          },
          pause(p) {
            userPaused = p;
            if (p) timer?.pause();
            else if (inView) timer?.resume();
          },
        };

        const view = document.createElement("canvas");
        view.setAttribute("aria-hidden", "true");
        view.setAttribute("data-pour-canvas", "");
        view.className = "pointer-events-none fixed inset-0 block h-full w-full";
        view.style.zIndex = "40"; // over the page, under the header (z-50)
        view.style.visibility = "hidden";
        document.body.append(view);
        const nav = navigator as Navigator & { deviceMemory?: number };
        const mobile = window.matchMedia("(max-width: 767px)").matches;
        const lite = (nav.hardwareConcurrency || 4) <= 4 || (nav.deviceMemory ?? 8) <= 4;
        let pour: GlassPour | null = null;
        const tick = () =>
          pour?.update({ scrollY: window.scrollY, vw: window.innerWidth, vh: window.innerHeight, slot: productBox.getBoundingClientRect(), hero: HERO_POUR_LINKED ? heroSpill.get() : null });
        const fail = (e: unknown) => {
          if (gone) return;
          log.warn("anatomy.glass_failed", { reasonCode: errorName(e) });
          gsap.ticker.remove(tick);
          pour?.dispose();
          pour = null;
          view.remove();
          timer?.kill();
          st.kill();
          el.removeAttribute("data-glass");
          if (shadow) shadow.style.opacity = "";
          cleanup = fallback();
        };
        import("./pour/glass-pour")
          .then((m) => m.createGlassPour(view, { mobile, lite, backdrop: getComputedStyle(el).backgroundColor }))
          .then((gp) => {
            if (gone) return gp.dispose();
            pour = gp;
            el.setAttribute("data-glass", "");
            view.addEventListener("webglcontextlost", () => fail(new Error("context lost")), { once: true });
            gsap.ticker.add(tick);
            tick();
          })
          .catch(fail);

        return () => {
          gone = true;
          gsap.ticker.remove(tick);
          pour?.dispose();
          view.remove();
          timer?.kill();
          st.kill();
          cleanup?.();
          api.current = null;
        };
      };

      const startParticles = (): (() => void) => {
        const w = window.innerWidth;
        const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4;
        const gridWidth = Math.round((w >= 1024 ? 120 : w >= 640 ? 96 : 72) * (lowPower ? 0.8 : 1));
        const ambient = w >= 1024 ? 2200 : w >= 640 ? 1500 : 900;
        const scene = createParticleScene({
          canvas,
          productBox,
          productSrc: packCutout(FEATURED[0].slug),
          gridWidth,
          ambient,
          reduced,
          onFrame,
        });

        showInfo(0, true);

        // no particles: plain cross-fades, switched by the dots only
        if (reduced || !scene.ok) {
          photos.forEach((ph, j) => (ph.style.opacity = j === 0 ? "1" : "0"));
          api.current = {
            go(i) {
              idx = i;
              photos.forEach((ph, j) => (ph.style.opacity = j === i ? "1" : "0"));
              showInfo(i, true);
            },
            pause() {},
          };
          return () => scene.destroy();
        }

        scene.preload(FEATURED.map((f) => packCutout(f.slug)));
        let alive = true;
        let active: gsap.core.Animation | null = null;
        let queued: number | null = null;
        let userPaused = false;
        let inView = false;
        const prog = { p: 0 };
        const fade = { f: 1 };
        const setP = () => scene.setProgress(prog.p);
        const setF = () => scene.setFade(fade.f);
        const run = <T extends gsap.core.Animation>(a: T) => {
          active = a;
          if (userPaused || !inView) a.pause();
          return a;
        };

        const loop = async () => {
          // the disc draws itself, then the first pack assembles
          await run(gsap.to(prog, { p: DISC, duration: 0.9, ease: "power1.out", onUpdate: setP }));
          while (alive) {
            await run(gsap.to(prog, { p: FORMED, duration: IN, ease: "none", onUpdate: setP }));
            if (!alive) return;
            if (queued === null) await run(gsap.to({}, { duration: HOLD }));
            if (!alive) return;
            const next = queued ?? (idx + 1) % FEATURED.length;
            queued = null;
            gsap.to(infos[idx], { autoAlpha: 0, y: -8, duration: 0.35, ease: "power1.in" });
            await run(gsap.to(prog, { p: DISC, duration: OUT, ease: "power2.in", onUpdate: setP }));
            await run(gsap.to(fade, { f: 0, duration: 0.18, ease: "none", onUpdate: setF }));
            if (!alive) return;
            await scene.swap(packCutout(FEATURED[next].slug));
            idx = next;
            showInfo(idx);
            await run(gsap.to(fade, { f: 1, duration: 0.22, ease: "none", onUpdate: setF }));
          }
        };

        const st = ScrollTrigger.create({
          trigger: el,
          start: "top 75%",
          end: "bottom 25%",
          onToggle: (s) => {
            inView = s.isActive;
            if (inView && !userPaused) active?.resume();
            else active?.pause();
          },
        });
        inView = st.isActive;
        void loop();

        api.current = {
          go(i) {
            if (i === idx) return;
            queued = i;
            // skip the rest of the hold, if that is what is running
            if (active && prog.p >= FORMED - 1e-3) active.progress(1);
          },
          pause(p) {
            userPaused = p;
            if (p) active?.pause();
            else if (inView) active?.resume();
          },
        };

        return () => {
          alive = false;
          active?.kill();
          st.kill();
          scene.destroy();
          api.current = null;
        };
      };

      return !reduced && glassPourWanted() ? startGlass(startParticles) : startParticles();
    },
    { scope: root },
  );

  const togglePause = () => {
    setPaused((p) => {
      api.current?.pause(!p);
      return !p;
    });
  };

  return (
    <section ref={root} className="relative overflow-hidden bg-cream" aria-labelledby="anatomy-title">
      <canvas data-ps-canvas aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />

      <div className="container-site relative z-10 pb-10 pt-[clamp(2.5rem,5vw,4rem)] lg:pb-12">
        {/* heading: the featured product */}
        <div className="text-center">
          <p className="eyebrow text-[11px] text-forest/65">( Inside the valley )</p>
          <h2 id="anatomy-title" className="mt-3 text-[clamp(2rem,4.4vw,4rem)] uppercase leading-[0.9] text-forest-deep">
            <span className="block">Anatomy of a pack of</span>
            <span className="mt-1 grid">
              {FEATURED.map((f, i) => (
                <span key={f.slug} data-ps-info={i} className={`block text-leaf [grid-area:1/1] ${i === 0 ? "" : "invisible opacity-0"}`}>
                  {f.name}
                </span>
              ))}
            </span>
          </h2>
        </div>

        {/* three features | the pack | three features */}
        <div className="mt-8 grid grid-cols-2 items-center gap-x-5 gap-y-8 lg:mt-6 lg:grid-cols-[1fr_minmax(0,auto)_1fr] lg:gap-x-10">
          <div className="order-2 grid lg:order-1">
            {FEATURED.map((f, i) => (
              <FeatureList key={f.slug} index={i} items={f.left} />
            ))}
          </div>

          <div
            data-ps-product
            className="relative order-1 col-span-2 mx-auto h-[clamp(260px,52vw,380px)] w-[min(72vw,320px)] lg:order-2 lg:col-span-1 lg:h-[min(50vh,470px)] lg:w-[min(26vw,380px)]"
          >
            <span
              aria-hidden
              data-ps-shadow
              className="absolute -bottom-[2%] left-1/2 h-[6%] w-[70%] -translate-x-1/2 rounded-[50%] bg-forest-deep/20 blur-[14px]"
            />
            {FEATURED.map((f, i) => (
              <div
                key={f.slug}
                data-ps-photo
                data-first={i === 0 ? "" : undefined}
                className={`absolute inset-0 will-change-[opacity] ${i === 0 ? "" : "opacity-0"}`}
              >
                <Image
                  src={packCutout(f.slug)}
                  alt={`Velora Valley ${f.name}`}
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 400px, 72vw"
                  className="object-contain drop-shadow-[0_24px_24px_rgba(18,30,10,.3)]"
                />
              </div>
            ))}
          </div>

          <div className="order-3 grid">
            {FEATURED.map((f, i) => (
              <FeatureList key={f.slug} index={i} items={f.right} />
            ))}
          </div>
        </div>

        {/* which category is showing; pick one, or pause the rotation */}
        <div className="mt-8 flex items-center justify-center gap-3">
          <div className="flex flex-wrap justify-center gap-1.5">
            {FEATURED.map((f, i) => (
              <button
                key={f.slug}
                type="button"
                data-ps-dot
                aria-current={i === 0 ? "true" : "false"}
                onClick={() => api.current?.go(i)}
                className="eyebrow rounded-full border-[1.5px] border-forest/20 px-3 py-1.5 text-[10px] text-forest/70 transition-colors hover:border-forest aria-[current=true]:border-forest-deep aria-[current=true]:bg-forest-deep aria-[current=true]:text-cream"
              >
                {f.category}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={togglePause}
            aria-pressed={paused}
            aria-label={paused ? "Resume product rotation" : "Pause product rotation"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-forest/25 text-forest transition-colors hover:border-forest"
          >
            {paused ? (
              <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden>
                <path d="M7 4l13 8-13 8z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden>
                <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* the brand, in brief */}
      <div className="container-site relative z-10 pb-14 lg:pb-20">
        {/* decorative layer (out of flow): valley contour lines behind the copy */}
        <ValleyContours />
        <div className="relative grid gap-6 border-t-[1.5px] border-forest/15 pt-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          {/* ornament centred on the rule */}
          <span data-deco aria-hidden className="pointer-events-none absolute left-1/2 top-0 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 bg-cream px-3 text-gold">
            <span className="h-px w-6 bg-gold/60" />
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden>
              <path d="M12 2c1.2 4.4 3.6 6.8 8 8-4.4 1.2-6.8 3.6-8 8-1.2-4.4-3.6-6.8-8-8 4.4-1.2 6.8-3.6 8-8z" />
            </svg>
            <span className="h-px w-6 bg-gold/60" />
          </span>
          <div>
            <h3 data-reveal="up" className="text-[clamp(2.2rem,4vw,3.6rem)] leading-[0.9]">
              Namaste!
            </h3>
            <p data-reveal="up" className="mt-3 font-serif text-[clamp(1.1rem,1.5vw,1.35rem)] leading-snug">
              Velora Valley is the brand of{" "}
              <strong className="bg-[linear-gradient(transparent_64%,rgba(244,203,77,0.42)_64%,rgba(244,203,77,0.42)_92%,transparent_92%)] font-medium [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
                {site.company}
              </strong>
              , based in Anantapur, Andhra Pradesh.
            </p>
            <p data-reveal="up" className="mt-3 max-w-[60ch] text-[13px] leading-relaxed text-forest/75">
              We are manufacturers, processors and packers of dry fruits, nuts, all types of dates and seeds, and chocolates, jams, tutti frutti,
              candied karonda cherry and mixed jellies.
            </p>
          </div>
          <div>
            <ul data-reveal="up" className="border-t-[1.5px] border-forest/15">
              {[
                [productCount, "Products"],
                [variantCount, "Pack sizes"],
                ["India", "Retail, bulk & distribution"],
              ].map(([v, l], i) => (
                <li key={String(l)} className="flex items-baseline gap-4 border-b-[1.5px] border-forest/15 py-2">
                  <span className="eyebrow relative w-6 shrink-0 text-[10px] text-gold-deep">
                    {String(i + 1).padStart(2, "0")}
                    <span data-deco aria-hidden className="absolute -left-3 top-1/2 h-1 w-1 -translate-y-1/2 rotate-45 bg-gold" />
                  </span>
                  <span className="display text-[clamp(1.5rem,2.2vw,2.1rem)] leading-none">{v}</span>
                  <span className="ml-auto text-right text-[12px] text-forest/70">{l}</span>
                </li>
              ))}
            </ul>
            <div data-reveal="up" className="mt-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-forest/60">With care,</p>
              <p className="script text-[32px] text-leaf">
                <span className="relative">
                  Team Anantha Food Products
                  {/* hand-drawn swash under the signature (inline span: the line box is unchanged) */}
                  <svg data-deco aria-hidden viewBox="0 0 300 18" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-1.5 left-[2%] h-[12px] w-[96%] text-gold">
                    <path d="M2 12 C 60 4, 120 16, 180 9 S 270 4, 298 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Decorative, static: faint contour lines of a valley behind the brand copy (no layout, no motion). */
function ValleyContours() {
  return (
    <svg
      data-deco
      aria-hidden
      viewBox="0 0 1200 320"
      preserveAspectRatio="xMidYMax slice"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[78%] w-full text-forest opacity-[0.07] [mask-image:linear-gradient(to_bottom,transparent,#000_40%)]"
    >
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <path
          key={k}
          d={`M0 ${120 + k * 34} C 180 ${70 + k * 36}, 330 ${190 + k * 22}, 520 ${150 + k * 30} S 860 ${60 + k * 40}, 1020 ${130 + k * 30} S 1160 ${170 + k * 22}, 1200 ${150 + k * 30}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={k % 3 === 0 ? 1.6 : 1}
        />
      ))}
    </svg>
  );
}

function FeatureList({ index, items }: { index: number; items: Feature[] }) {
  return (
    <ul data-ps-info={index} className={`flex flex-col gap-6 [grid-area:1/1] lg:gap-9 ${index === 0 ? "" : "invisible opacity-0"}`}>
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex flex-col items-center text-center">
          <Icon width={30} height={30} strokeWidth={1.4} className="text-forest-deep" />
          <p className="display mt-2.5 text-[clamp(1rem,1.5vw,1.35rem)] uppercase leading-none text-forest-deep">{title}</p>
          <p className="mt-1.5 max-w-[30ch] text-[12.5px] leading-snug text-forest/75 lg:text-[13.5px]">{text}</p>
        </li>
      ))}
    </ul>
  );
}
