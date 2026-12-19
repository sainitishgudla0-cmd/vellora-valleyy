"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Logo } from "@/components/layout/Header";
import { LoginForm, SignupForm } from "./AuthForms";
import { LIQUID_DURATION, PANEL } from "./liquid";

type Mode = "login" | "signup";

const EASE = [0.76, 0, 0.24, 1] as const;

/**
 * The /login and /signup card. It lives in the (auth) layout, so moving between
 * the two routes keeps it mounted and the cream "liquid" panel pours from one
 * side of the card to the other while the forms swap.
 */
export function LiquidAuth() {
  const pathname = usePathname();
  const mode: Mode = pathname.startsWith("/signup") ? "signup" : "login";
  const reduce = useReducedMotion();

  // Morph only after a real switch, never on first paint. State is adjusted
  // while rendering when the route changes (React's "storing information from
  // previous renders" pattern), and the effect only ends the move.
  const [shown, setShown] = useState<Mode>(mode);
  const [frames, setFrames] = useState<string[]>([mode === "login" ? PANEL.left : PANEL.right]);
  const [moving, setMoving] = useState(false);
  if (shown !== mode) {
    setShown(mode);
    setFrames(reduce ? [mode === "login" ? PANEL.left : PANEL.right] : mode === "signup" ? PANEL.toRight : PANEL.toLeft);
    setMoving(!reduce);
  }
  useEffect(() => {
    if (!moving) return;
    const t = setTimeout(() => setMoving(false), LIQUID_DURATION * 1000);
    return () => clearTimeout(t);
  }, [moving, frames]);

  const duration = reduce ? 0 : LIQUID_DURATION;
  const panelOnLeft = mode === "login";

  return (
    <div className="relative isolate overflow-hidden bg-forest-ink">
      <Bokeh />
      <div className="container-site relative flex min-h-[calc(100svh-80px)] items-center justify-center py-10 md:py-16">
        <div className="relative w-full max-w-[1040px] overflow-hidden rounded-[28px] bg-forest shadow-lift ring-1 ring-cream/10 md:h-[640px]">
          {/* Desktop: the liquid panel */}
          <svg className="pointer-events-none absolute inset-0 hidden h-full w-full md:block" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="auth-cream" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor="#fbf8f1" />
                <stop offset="1" stopColor="#eef1df" />
              </linearGradient>
            </defs>
            <motion.path
              key={frames.join("|")}
              fill="url(#auth-cream)"
              initial={{ d: frames[0] }}
              animate={{ d: frames }}
              transition={{ duration: frames.length > 1 ? duration : 0, ease: EASE, times: frames.length > 1 ? [0, 0.32, 0.68, 1] : undefined }}
            />
          </svg>

          {/* Desktop: brand art riding on the panel. It ducks out while the liquid moves. */}
          <motion.div
            className="absolute inset-y-0 hidden w-1/2 md:block"
            initial={false}
            animate={{ left: panelOnLeft ? "0%" : "50%" }}
            transition={{ duration: 0, delay: reduce ? 0 : duration / 2 }}
            aria-hidden
          >
            <motion.div
              className="h-full"
              initial={false}
              animate={moving ? { opacity: [1, 0, 0, 1], scale: [1, 0.92, 0.92, 1], filter: ["blur(0px)", "blur(8px)", "blur(8px)", "blur(0px)"] } : { opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ duration, ease: EASE, times: [0, 0.25, 0.7, 1] }}
            >
              <BrandArt align={panelOnLeft ? "left" : "right"} />
            </motion.div>
          </motion.div>

          {/* Mobile: a static cream header with a gently rocking wave */}
          <div className="relative md:hidden">
            <div className="bg-cream-light px-6 pb-2 pt-6">
              <Link href="/" aria-label="Velora Valley home">
                <Logo className="w-[140px]" />
              </Link>
            </div>
            <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="block h-8 w-full" aria-hidden>
              <motion.path
                fill="#fbf8f1"
                animate={reduce ? undefined : { d: ["M0 0 H100 V5 C80 14 62 0 44 7 C28 13 14 4 0 8 Z", "M0 0 H100 V8 C82 2 64 12 46 5 C30 0 16 11 0 5 Z", "M0 0 H100 V5 C80 14 62 0 44 7 C28 13 14 4 0 8 Z"] }}
                initial={{ d: "M0 0 H100 V5 C80 14 62 0 44 7 C28 13 14 4 0 8 Z" }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              />
            </svg>
          </div>

          {/* Forms: sign-in sits right of the panel, sign-up left of it */}
          <FormSlot side="right" active={mode === "login"} duration={duration}>
            <LoginForm />
          </FormSlot>
          <FormSlot side="left" active={mode === "signup"} duration={duration}>
            <SignupForm />
          </FormSlot>
        </div>
      </div>
    </div>
  );
}

function FormSlot({ side, active, duration, children }: { side: "left" | "right"; active: boolean; duration: number; children: React.ReactNode }) {
  const away = side === "right" ? 40 : -40;
  return (
    <motion.div
      className={`flex items-center justify-center px-6 pb-10 pt-4 md:absolute md:inset-y-0 md:w-1/2 md:px-10 md:py-8 ${side === "right" ? "md:right-0" : "md:left-0"} ${active ? "" : "max-md:hidden"}`}
      initial={false}
      animate={{ opacity: active ? 1 : 0, x: active ? 0 : away }}
      transition={{ duration: duration * 0.45, ease: [0.16, 1, 0.3, 1], delay: active ? duration * 0.55 : 0 }}
      inert={!active}
      aria-hidden={!active}
    >
      {children}
    </motion.div>
  );
}

function BrandArt({ align }: { align: "left" | "right" }) {
  return (
    <div className="relative flex h-full flex-col p-9">
      <Link href="/" aria-label="Velora Valley home" className={`pointer-events-auto relative z-10 ${align === "right" ? "self-end" : "self-start"}`} tabIndex={-1}>
        <Logo className="w-[150px]" />
      </Link>
      <div className={`relative flex flex-1 items-center ${align === "right" ? "justify-end pr-6" : "justify-start pl-6"}`}>
        <div className="relative aspect-square w-[min(330px,80%)]">
          {/* soft halo, like a snow globe */}
          <div className="absolute -inset-6 rounded-full bg-sage/50 blur-2xl" />
          <div className="absolute inset-0 overflow-hidden rounded-full shadow-polaroid ring-[10px] ring-cream-light">
            <Image src="/images/brand/valley-wide.webp" alt="" fill sizes="330px" className="object-cover" priority />
          </div>
          <Float className="-right-3 top-2 h-[84px] w-[84px]" src="/images/products/premium-cashews/lifestyle.webp" delay={0} />
          <Float className="-left-6 bottom-10 h-[70px] w-[70px]" src="/images/products/safawi-dates/lifestyle.webp" delay={1.2} />
          <Float className="-bottom-3 right-10 h-[58px] w-[58px]" src="/images/products/salted-roasted-pistachios/lifestyle.webp" delay={2.1} />
        </div>
      </div>
      <p className={`font-script text-[26px] leading-tight text-forest/80 ${align === "right" ? "self-end text-right" : ""}`}>Nature&apos;s finest, picked for you.</p>
      <p className={`eyebrow mt-1 text-forest/50 ${align === "right" ? "self-end" : ""}`}>Anantha Food Products</p>
    </div>
  );
}

function Float({ className, src, delay }: { className: string; src: string; delay: number }) {
  return (
    <motion.div
      className={`absolute overflow-hidden rounded-full shadow-card ring-4 ring-cream-light ${className}`}
      animate={{ y: [0, -10, 0], rotate: [0, 4, 0] }}
      transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay }}
    >
      <Image src={src} alt="" fill sizes="90px" className="object-cover" />
    </motion.div>
  );
}

/** Slow floating light spots behind the card. */
function Bokeh() {
  const dots = [
    { l: "6%", t: "14%", s: 90, d: 0 },
    { l: "88%", t: "10%", s: 60, d: 2 },
    { l: "80%", t: "78%", s: 120, d: 1 },
    { l: "12%", t: "82%", s: 50, d: 3 },
    { l: "48%", t: "4%", s: 36, d: 1.5 },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
      {dots.map((b, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-sage/10 blur-[2px]"
          style={{ left: b.l, top: b.t, width: b.s, height: b.s }}
          animate={{ y: [0, -18, 0], opacity: [0.5, 0.9, 0.5] }}
          transition={{ duration: 8 + i, repeat: Infinity, ease: "easeInOut", delay: b.d }}
        />
      ))}
    </div>
  );
}
