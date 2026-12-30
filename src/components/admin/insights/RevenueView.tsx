"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { formatPrice } from "@/lib/format";
import { compactRupees, groupDaily, shortDay, type DayPoint, type InsightTotals } from "@/lib/ops/insights";
import { RollingNumber, useEase } from "./motion";
import { rupees } from "./shared";
import s from "./insights.module.css";

const GROUPS = [
  [1, "Daily"],
  [7, "Weekly"],
] as const;

/** Sales bars that regroup by day or week, and how the period's sales turn into collected money. */
export function RevenueView({ daily, totals }: { daily: DayPoint[]; totals: InsightTotals }) {
  const ease = useEase();
  const [size, setSize] = useState<number>(1);
  const bars = groupDaily(daily, size);
  const max = Math.max(1, ...bars.map((b) => b.sales));
  const labelEvery = Math.ceil(bars.length / 8);
  const gross = totals.kpis.grossSales.value;
  const collected = Math.round(gross * totals.kpis.collectedShare);
  const [online, cod] = totals.byPayment;
  const steps = [
    { label: "Online", from: 0, to: online.value, tone: "var(--up)", text: `+${compactRupees(online.value)}` },
    { label: "Pay on delivery", from: online.value, to: online.value + cod.value, tone: "var(--up)", text: `+${compactRupees(cod.value)}` },
    { label: "Not yet paid", from: collected, to: gross, tone: "var(--down)", text: `−${compactRupees(gross - collected)}` },
    { label: "Collected", from: 0, to: collected, tone: "var(--accent)", text: compactRupees(collected) },
  ];
  return (
    <div className={s.revenue}>
      <div className={`${s.glass} ${s.card}`}>
        <div className={s.cardHead}>
          <span>
            <span className={s.cardTitle}>Revenue</span>
            <span className={`${s.kpiValue} mt-1 block`}>
              <RollingNumber value={gross} format={rupees} />
            </span>
          </span>
          <div className={s.segment} role="group" aria-label="Group bars">
            {GROUPS.map(([n, label]) => (
              <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)}>
                {size === n && <motion.span layoutId="vv-group" className={s.segmentOn} transition={ease(0, 0.35)} />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={s.columns} role="img" aria-label={`Gross sales by ${size === 1 ? "day" : "week"}`}>
          {bars.map((b, i) => (
            <div key={`${size}-${b.day}`} className={s.column} title={`${size === 1 ? "" : "From "}${shortDay(b.day)}: ${formatPrice(b.sales)}, ${b.orders} orders`}>
              <motion.span className={i === bars.length - 1 ? s.columnNow : ""} initial={{ height: "0%" }} animate={{ height: `${Math.max(1, (b.sales / max) * 90)}%` }} transition={ease(Math.min(0.6, i * 0.02), 0.6)} />
              <em>{i % labelEvery === 0 ? shortDay(b.day) : ""}</em>
            </div>
          ))}
        </div>
      </div>
      <div className={`${s.glass} ${s.card}`}>
        <div className={s.cardHead}>
          <span className={s.cardTitle}>From orders to money received</span>
        </div>
        <div className={s.columns}>
          {steps.map((st, i) => (
            <div key={st.label} className={s.step}>
              <div className={s.stepArea}>
                <motion.span style={{ background: st.tone }} initial={{ height: "0%", bottom: "0%" }} animate={{ height: `${gross ? ((st.to - st.from) / gross) * 86 : 0}%`, bottom: `${gross ? (st.from / gross) * 86 : 0}%` }} transition={ease(0.15 + i * 0.18, 0.6)}>
                  <b>{st.text}</b>
                </motion.span>
              </div>
              <em>{st.label}</em>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
