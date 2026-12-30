"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { istDateTime, shortDay, istDay, type CustomerRow, type InsightSummary } from "@/lib/ops/insights";
import { RollingNumber, useEase } from "./motion";
import { PALETTE, STATUS_LABEL, initials, rupees } from "./shared";
import s from "./insights.module.css";

/** Customers of the period; picking one slides their panel in from the right. */
export function CustomersView({ customers, summary }: { customers: CustomerRow[]; summary: InsightSummary }) {
  const ease = useEase();
  const [picked, setPicked] = useState<string | null>(null);
  const customer = customers.find((c) => c.key === picked) ?? null;
  const total = summary.kpis.customers;
  const returning = Math.round(summary.kpis.returningShare * total);
  const maxSpend = Math.max(1, ...customers.map((c) => c.spend));

  return (
    <div className={s.customers}>
      <div className={`${s.glass} ${s.card}`}>
        <div className={s.cardHead}>
          <span className={s.cardTitle}>Customers</span>
          <span className={s.pill}>{customers.length < total ? `top ${customers.length} of ${total}` : total} · {summary.range}d</span>
        </div>
        {!customers.length && <p className={s.muted}>No customers in this period.</p>}
        <div>
          {customers.map((c, i) => (
            <motion.button type="button" key={c.key} className={s.person} aria-pressed={c.key === picked} onClick={() => setPicked(c.key === picked ? null : c.key)} initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} transition={ease(Math.min(i, 14) * 0.035, 0.45)}>
              {c.key === picked && <motion.span layoutId="vv-person" className={s.personOn} transition={ease(0, 0.35)} />}
              <span className={s.avatar} style={{ background: PALETTE[i % PALETTE.length] }}>
                {initials(c.name)}
              </span>
              <span className={s.grow}>
                <span className={`${s.ellipsis} block font-medium`}>{c.name}</span>
                <span className={`${s.ellipsis} block ${s.muted}`}>{c.city}</span>
              </span>
              <span className={`${s.pill} ${s.hideSm}`}>{c.wholesale ? "Wholesale" : c.returning ? "Returning" : "New"}</span>
              <span className={`${s.muted} ${s.hideSm}`}>
                {c.orders} order{c.orders === 1 ? "" : "s"}
              </span>
              <span className={s.num}>{rupees(c.spend)}</span>
            </motion.button>
          ))}
        </div>
      </div>

      <div className={s.side}>
        <AnimatePresence mode="popLayout" initial={false}>
          {customer ? (
            <CustomerPanel key={customer.key} customer={customer} from={summary.from} to={summary.to} onClose={() => setPicked(null)} />
          ) : (
            <motion.div key="segments" className={`${s.glass} ${s.card}`} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={ease(0, 0.35)}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>New and returning</span>
              </div>
              {(
                [
                  ["Returning", returning],
                  ["New", total - returning],
                ] as const
              ).map(([label, value], i) => (
                <div key={label} className="mb-4">
                  <div className="flex items-baseline justify-between">
                    <span className={s.muted}>{label}</span>
                    <span className={s.kpiValue}>
                      <RollingNumber value={value} format={(n) => Math.round(n).toLocaleString("en-IN")} />
                    </span>
                  </div>
                  <div className={`${s.barTrack} mt-1.5`}>
                    <motion.div className={s.barFill} style={{ background: PALETTE[i] }} initial={{ width: "0%" }} animate={{ width: `${total ? (value / total) * 100 : 0}%` }} transition={ease(0.2 + i * 0.1)} />
                  </div>
                </div>
              ))}
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Biggest spenders</span>
              </div>
              {customers.slice(0, 6).map((c, i) => (
                <div key={c.key} className={s.barRow}>
                  <span className={s.ellipsis}>{c.name}</span>
                  <span className={s.barTrack}>
                    <motion.span className={`${s.barFill} block`} style={{ background: PALETTE[i % PALETTE.length] }} initial={{ width: "0%" }} animate={{ width: `${(c.spend / maxSpend) * 100}%` }} transition={ease(0.3 + i * 0.07)} />
                  </span>
                  <span className={s.num}>{c.orders}</span>
                </div>
              ))}
              <p className={`${s.muted} mt-3`}>Select a customer to see their orders.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function CustomerPanel({ customer: c, from, to, onClose }: { customer: CustomerRow; from: string; to: string; onClose: () => void }) {
  const ease = useEase();
  const close = useRef<HTMLButtonElement>(null);
  const dismiss = useRef(onClose);
  useEffect(() => {
    dismiss.current = onClose;
  });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected && (document.activeElement === document.body || !document.activeElement)) opener.focus({ preventScroll: true });
    };
  }, []);
  const max = Math.max(1, ...c.activity);
  return (
    <motion.aside className={`${s.glass} ${s.card} ${s.panel}`} aria-label={`${c.name}: details`} data-testid="customer-panel" initial={{ opacity: 0, x: 90 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 90 }} transition={ease(0, 0.45)}>
      <div className={s.cardHead}>
        <span className="min-w-0">
          <span className={`${s.ellipsis} block text-[16px] font-semibold`}>{c.name}</span>
          <span className={s.muted}>{[c.city, c.state].filter(Boolean).join(", ")}</span>
        </span>
        <button ref={close} type="button" className={s.iconBtn} onClick={onClose} aria-label="Close customer details">
          ✕
        </button>
      </div>
      <dl className={s.facts}>
        <div>
          <dt>Spent</dt>
          <dd>
            <RollingNumber value={c.spend} format={rupees} duration={800} />
          </dd>
        </div>
        <div>
          <dt>Orders</dt>
          <dd>{c.orders}</dd>
        </div>
        <div>
          <dt>Not yet paid</dt>
          <dd>{rupees(c.unpaid)}</dd>
        </div>
        <div>
          <dt>Last order</dt>
          <dd>{shortDay(istDay(new Date(c.lastAt)))}</dd>
        </div>
      </dl>
      <div className={`${s.muted} mb-2 mt-4`}>Spending over the period</div>
      <div className={s.activityBars} aria-hidden>
        {c.activity.map((v, i) => (
          <motion.span key={i} className={v ? "" : s.zero} initial={{ height: "4%" }} animate={{ height: `${Math.max(4, (v / max) * 100)}%` }} transition={ease(0.15 + i * 0.018, 0.5)} />
        ))}
      </div>
      <div className={`${s.muted} mt-1 flex justify-between`}>
        <span>{shortDay(from)}</span>
        <span>{shortDay(to)}</span>
      </div>
      <div className={`${s.list} mt-4`}>
        {c.recent.map((o, i) => (
          <motion.div key={o.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={ease(0.2 + i * 0.07, 0.4)}>
            <Link href={`/admin/orders/${o.id}`} className={s.listItem}>
              <span className={s.grow}>
                <span className="block font-medium">{o.number}</span>
                <span className={s.muted}>{istDateTime(o.at)}</span>
              </span>
              <span className="text-right">
                <span className={`${s.num} block`}>{rupees(o.total)}</span>
                <span className={s.pill}>{STATUS_LABEL[o.status] ?? o.status}</span>
              </span>
            </Link>
          </motion.div>
        ))}
      </div>
    </motion.aside>
  );
}
