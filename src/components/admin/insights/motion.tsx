"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion, type Transition } from "framer-motion";
import s from "./insights.module.css";

export const EASE = [0.2, 0.8, 0.2, 1] as const;

/** Transition factory that collapses to "no animation" when the visitor asks for reduced motion. */
export function useEase() {
  const reduced = useReducedMotion();
  return (delay = 0, duration = 0.9): Transition => (reduced ? { duration: 0 } : { duration, delay, ease: [...EASE] });
}

/** Follows `target` with an ease-out, starting from 0 on first mount and from wherever it is on later changes. */
export function useTween(target: number, duration = 1200, delay = 0): number {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const ms = reduced ? 0 : duration;
    const begin = performance.now() + (reduced ? 0 : delay);
    let raf = 0;
    const step = (now: number) => {
      const t = ms === 0 ? 1 : Math.min(1, Math.max(0, (now - begin) / ms));
      const next = t === 1 ? target : from + (target - from) * (1 - Math.pow(1 - t, 4));
      current.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // `delay` only matters for the first run
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration, reduced]);
  return value;
}

/** A figure that rolls to its new value; the digits still moving are softened. Screen readers get the final value only. */
export function RollingNumber({ value, format, duration = 1200, delay = 0 }: { value: number; format: (n: number) => string; duration?: number; delay?: number }) {
  const v = useTween(value, duration, delay);
  const final = format(value);
  const text = format(v);
  let same = 0;
  while (text.length === final.length && same < text.length && text[same] === final[same]) same += 1;
  const settled = text === final;
  return (
    <span>
      <span className="sr-only">{final}</span>
      <span aria-hidden>
        {settled ? text : text.slice(0, same)}
        {!settled && <span className={s.rolling}>{text.slice(same)}</span>}
      </span>
    </span>
  );
}
