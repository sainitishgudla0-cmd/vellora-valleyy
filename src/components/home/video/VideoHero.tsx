"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconArrowRight, IconChevron } from "@/components/ui/Icons";
import { cn } from "@/lib/format";
import { HERO_SLIDES as SLIDES, framingAt } from "./slides";
import css from "./VideoHero.module.css";

/** seconds of film before the carousel moves on; a film picks up where it was left, so all of it is seen over time */
const STAY = 20;

/**
 * The homepage hero (ADR 0040): two silent films in a carousel. Wide screens: words on the left, film on the right.
 * Phones and tablets: the film first, then the words. Only the film on show ever plays.
 */
export function VideoHero() {
  const root = useRef<HTMLElement>(null);
  const films = useRef<(HTMLVideoElement | null)[]>([]);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(true); // the visitor's own pause button
  const [seen, setSeen] = useState(false);
  const [warm, setWarm] = useState(false); // fetch the second film once the first is running well
  const busy = useRef({ mouse: false, keys: false, touch: false }); // while any is true it does not move on by itself
  const since = useRef(0);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback((to: number) => setNow((to + SLIDES.length) % SLIDES.length), []);
  const restartStay = () => {
    const v = films.current[now];
    since.current = !v || v.ended ? 0 : v.currentTime;
  };

  useEffect(() => {
    let first = true;
    const io = new IntersectionObserver(
      ([e]) => {
        // reduced motion: the film waits for its play button
        if (first && window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
        first = false;
        setSeen(e.isIntersecting);
      },
      { threshold: 0.15 },
    );
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const v = films.current[now];
    if (v) since.current = v.ended ? 0 : v.currentTime;
  }, [now]);

  useEffect(() => {
    films.current.forEach((v, i) => {
      if (!v) return;
      v.muted = true;
      if (i === now && playing && seen) v.play().catch(() => {}); // refused (data saver, low power): the poster stays
      else v.pause();
    });
  }, [now, playing, seen]);

  // keep the subject of each shot in view, on the very frame the film cuts
  useEffect(() => {
    const v = films.current[now];
    if (!v) return;
    const { framing } = SLIDES[now];
    const frame = (t: number) => {
      const y = `50% ${framingAt(framing, t)}%`;
      if (v.style.objectPosition !== y) v.style.objectPosition = y;
    };
    frame(v.currentTime);
    if (!("requestVideoFrameCallback" in v)) {
      const el = v as HTMLVideoElement;
      const tick = () => frame(el.currentTime);
      el.addEventListener("timeupdate", tick);
      return () => el.removeEventListener("timeupdate", tick);
    }
    let id = 0;
    const tick = (_: number, meta: { mediaTime: number }) => {
      frame(meta.mediaTime);
      id = v.requestVideoFrameCallback(tick);
    };
    id = v.requestVideoFrameCallback(tick);
    return () => v.cancelVideoFrameCallback(id);
  }, [now]);

  const held = () => Object.values(busy.current).some(Boolean);
  const set = (by: "mouse" | "keys" | "touch", on: boolean) => {
    busy.current[by] = on;
    if (!held()) restartStay();
  };

  return (
    <section
      ref={root}
      data-hero="video"
      aria-roledescription="carousel"
      aria-label="Velora Valley in film"
      className={css.hero}
      style={{ backgroundColor: SLIDES[now].tone }}
      onPointerEnter={(e) => e.pointerType === "mouse" && set("mouse", true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && set("mouse", false)}
      onFocus={(e) => e.target.matches(":focus-visible") && set("keys", true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && set("keys", false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(now - 1);
        else if (e.key === "ArrowRight") go(now + 1);
      }}
      onTouchStart={(e) => {
        set("touch", true);
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const from = touch.current;
        touch.current = null;
        set("touch", false);
        if (!from) return;
        const dx = e.changedTouches[0].clientX - from.x;
        const dy = e.changedTouches[0].clientY - from.y;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) go(now + (dx < 0 ? 1 : -1));
      }}
      onTouchCancel={() => set("touch", false)}
    >
      <h1 className="sr-only">Velora Valley: dry fruits, nuts, seeds, dates and chocolates</h1>

      <div className={css.films}>
        {SLIDES.map((s, i) => (
          <video
            key={s.key}
            ref={(el) => {
              films.current[i] = el;
            }}
            src={s.video}
            poster={s.poster}
            muted
            playsInline
            disablePictureInPicture
            preload={i === 0 || warm ? "auto" : "none"}
            aria-label={s.label}
            aria-hidden={i !== now}
            data-active={i === now ? "" : undefined}
            className={css.film}
            style={{ objectPosition: `50% ${s.framing[0][1]}%` }}
            onTimeUpdate={(e) => {
              if (i !== now) return;
              const t = e.currentTarget.currentTime;
              if (!warm && t > 6) setWarm(true);
              if (!held() && t - since.current >= STAY) go(now + 1);
            }}
            onEnded={(e) => {
              if (i !== now) return;
              if (held()) {
                since.current = 0;
                e.currentTarget.play().catch(() => {});
              } else go(now + 1);
            }}
          />
        ))}
      </div>

      <div className={css.panel}>
        <div className={css.words}>
          {SLIDES.map((s, i) => (
            <div key={s.key} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${SLIDES.length}`} aria-hidden={i !== now} data-active={i === now ? "" : undefined} className={css.slide}>
              <p className={css.product}>{s.product}</p>
              <h2 className={css.headline}>{s.headline}</h2>
              <p className={css.text}>{s.text}</p>
              <Link href={s.href} data-hero-cta className="btn btn-forest btn-lg">
                {s.cta} <IconArrowRight width={18} height={18} aria-hidden />
              </Link>
            </div>
          ))}
        </div>
        <div className={css.controls}>
          {SLIDES.map((s, i) => (
            <button key={s.key} type="button" onClick={() => go(i)} aria-label={`Show ${s.product}`} aria-current={i === now ? "true" : undefined} className={css.dot} />
          ))}
          <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause film" : "Play film"} className={css.pause}>
            <svg width={14} height={14} viewBox="0 0 14 14" fill="currentColor" aria-hidden>
              {playing ? <path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" /> : <path d="M3 1.2v11.6L12.4 7z" />}
            </svg>
          </button>
        </div>
      </div>

      <button type="button" onClick={() => go(now - 1)} aria-label="Previous film" className={cn(css.arrow, css.prev)}>
        <IconChevron width={22} height={22} className="rotate-90" aria-hidden />
      </button>
      <button type="button" onClick={() => go(now + 1)} aria-label="Next film" className={cn(css.arrow, css.next)}>
        <IconChevron width={22} height={22} className="-rotate-90" aria-hidden />
      </button>
    </section>
  );
}
