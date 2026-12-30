"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { formatPrice } from "@/lib/format";
import { shortDay, type DayPoint } from "@/lib/ops/insights";
import { useEase } from "./motion";
import s from "./insights.module.css";

/** Slider over the days of the period. Dragging it (or the arrow keys) rewinds every panel to the end of that day. */
export function Timeline({ daily, index, onChange }: { daily: DayPoint[]; index: number; onChange: (i: number) => void }) {
  const last = daily.length - 1;
  const live = index === last;
  const ease = useEase();
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });
  useEffect(() => {
    if (!playing) return;
    let i = 0;
    const id = window.setInterval(
      () => {
        i += 1;
        change.current(Math.min(i, last));
        if (i >= last) setPlaying(false);
      },
      Math.max(60, 5000 / Math.max(1, last)),
    );
    return () => window.clearInterval(id);
  }, [playing, last]);

  const max = Math.max(1, ...daily.map((d) => d.sales));
  const best = daily.reduce((b, d, i) => (d.sales > daily[b].sales ? i : b), 0);
  const at = daily[index];
  const pos = ((index + 0.5) / daily.length) * 100;

  return (
    <div className={`${s.glass} ${s.timeline}`} data-testid="insights-timeline">
      <button
        type="button"
        className={`${s.liveBtn} ${live ? s.liveOn : s.liveBack}`}
        onClick={() => {
          setPlaying(false);
          onChange(last);
        }}
        disabled={live}
      >
        {live ? (
          <>
            <span className={s.pulse} aria-hidden /> Live
          </>
        ) : (
          "↺ Back to live"
        )}
      </button>
      <button
        type="button"
        className={s.iconBtn}
        aria-label={playing ? "Stop replay" : "Replay the period day by day"}
        onClick={() => {
          if (playing) return setPlaying(false);
          onChange(0);
          setPlaying(true);
        }}
      >
        {playing ? "■" : "▶"}
      </button>
      <div className={s.track}>
        <div className={s.trackBars} aria-hidden>
          {daily.map((d, i) => (
            <motion.span key={d.day} className={`${s.trackBar} ${i > index ? s.trackOff : ""} ${i === best ? s.trackBest : ""}`} initial={{ height: "0%" }} animate={{ height: `${Math.max(8, (d.sales / max) * 100)}%` }} transition={ease(0.15 + (i / daily.length) * 0.9, 0.5)} />
          ))}
        </div>
        <motion.div className={s.handle} aria-hidden initial={false} animate={{ left: `${pos}%` }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }}>
          {!live && (
            <span className={`${s.handleTag} ${pos < 15 ? s.tagRight : pos > 85 ? s.tagLeft : ""}`}>
              <strong>
                {shortDay(at.day)}
                {index === best ? " · best day" : ""}
              </strong>
              {formatPrice(at.sales)} · {at.orders} order{at.orders === 1 ? "" : "s"}
            </span>
          )}
        </motion.div>
        <input
          type="range"
          className={s.range}
          min={0}
          max={last}
          value={index}
          aria-label="Show the dashboard as of day"
          aria-valuetext={live ? "Today, live" : shortDay(at.day)}
          onChange={(e) => {
            setPlaying(false);
            onChange(Number(e.target.value));
          }}
        />
      </div>
      <span className={`${s.chip} ${s.hideSm}`}>{live ? `Today, ${shortDay(at.day)}` : `${last - index} day${last - index === 1 ? "" : "s"} ago`}</span>
    </div>
  );
}
