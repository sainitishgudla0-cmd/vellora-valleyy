"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { formatPrice } from "@/lib/format";
import { INSIGHT_RANGES, compactRupees, istDateTime, istTime, shortDay, type CustomerRow, type DayPoint, type InsightFrame, type InsightSummary, type InsightTotals, type Kpi, type Share } from "@/lib/ops/insights";
import type { ActivityItem } from "@/lib/ops/insights-data";
import { CustomersView } from "./CustomersView";
import { RevenueView } from "./RevenueView";
import { Timeline } from "./Timeline";
import { curveY, smoothPath } from "./curve";
import { RollingNumber, useEase, useTween } from "./motion";
import { PALETTE, STATUS_LABEL, initials, pct, rupees } from "./shared";
import s from "./insights.module.css";

type Look = "light" | "dark" | "light-mono" | "dark-mono";
const LOOKS: readonly string[] = ["light", "dark", "light-mono", "dark-mono"];
const THEME_KEY = "vv-admin-insights-theme";
/** While the page is live and visible it asks the server for fresh numbers this often. */
const REFRESH_MS = 60_000;

const VIEWS = [
  ["overview", "Overview"],
  ["customers", "Customers"],
  ["revenue", "Revenue"],
] as const;
type View = (typeof VIEWS)[number][0];

// The look lives in localStorage (falls back to the OS preference); a tiny external store keeps SSR markup stable.
const themeListeners = new Set<() => void>();
function subscribeTheme(cb: () => void) {
  themeListeners.add(cb);
  return () => themeListeners.delete(cb);
}
function readLook(): Look {
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved && LOOKS.includes(saved)) return saved as Look;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function writeLook(t: Look) {
  window.localStorage.setItem(THEME_KEY, t);
  themeListeners.forEach((cb) => cb());
}

/** Switches the look; where the browser supports it, the new one spreads in a circle from the pressed button. */
function spreadLook(next: Look, from: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof document.startViewTransition !== "function") return writeLook(next);
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = document.startViewTransition(() => flushSync(() => writeLook(next)));
  transition.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {}); // skipped (for example the tab was hidden): the new look is already applied
}

export interface InsightsDashboardProps {
  summary: InsightSummary;
  timeline: InsightFrame[];
  customers: CustomerRow[];
  activity: ActivityItem[];
  truncated: boolean;
  identity: string;
  generatedAt: string;
}

export function InsightsDashboard({ summary, timeline, customers, activity, truncated, identity, generatedAt }: InsightsDashboardProps) {
  const look = useSyncExternalStore(subscribeTheme, readLook, () => "light" as Look);
  const dark = look.startsWith("dark");
  const mono = look.endsWith("mono");
  const ease = useEase();
  const router = useRouter();
  const [view, setView] = useState<View>("overview");
  // null = live; otherwise the last day included. A day outside the chosen range falls back to live.
  const [asOf, setAsOf] = useState<string | null>(null);

  const last = summary.daily.length - 1;
  const found = asOf === null ? -1 : summary.daily.findIndex((d) => d.day === asOf);
  const index = found === -1 ? last : found;
  const live = index === last;
  const frame = timeline[index];
  const totals: InsightTotals = live || !frame ? summary : frame;
  const daily = summary.daily.slice(0, index + 1);
  const items: ActivityItem[] =
    live || !frame ? activity : frame.recent.map((o) => ({ kind: "order", id: o.id, title: `Order ${o.number}`, detail: [o.name, o.city].filter(Boolean).join(" · "), status: o.status, amount: o.total, at: o.at }));
  const { kpis } = totals;

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [live, router]);

  const viewButtons = (group: string) =>
    VIEWS.map(([id, label]) => (
      <button key={id} type="button" className={`${s.navItem} ${view === id ? s.navOn : ""}`} aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}>
        {view === id && <motion.span layoutId={`vv-nav-${group}`} className={s.navPill} transition={ease(0, 0.4)} />}
        <span className="relative">{label}</span>
        {view === id && <span className={`${s.dot} relative`} />}
      </button>
    ));

  return (
    <div className={s.root} data-theme={dark ? "dark" : "light"} data-tone={mono ? "mono" : "glass"} data-testid="admin-insights">
      {/* the default cross-fade would hide the circular spread */}
      <style>{"::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}"}</style>
      <div className={s.layout}>
        <aside className={`${s.glass} ${s.sidebar}`}>
          <div className={s.brand}>
            <span className={s.logo}>VV</span> Velora Valley
          </div>
          <span className={s.navLabel}>Insights</span>
          {viewButtons("side")}
          <span className={s.navLabel}>Manage</span>
          {[
            ["Orders", "/admin?tab=orders"],
            ["Enquiries", "/admin?tab=enquiries"],
            ["Products", "/admin?tab=products"],
            ["Homepage", "/admin/homepage"],
            ["Photos & videos", "/admin/media"],
            ["Operations", "/admin?tab=operations"],
          ].map(([label, href]) => (
            <Link key={href} href={href} className={s.navItem}>
              {label} <span aria-hidden>→</span>
            </Link>
          ))}
          <div className={s.sideFoot}>
            <div className={s.ellipsis}>{identity}</div>
            <div className="mt-1">Times in IST</div>
          </div>
        </aside>

        <main className={s.main}>
          <div className={`${s.glass} ${s.topbar}`}>
            <span className={s.crumbs}>
              <Link href="/admin">Admin</Link> / <strong>{VIEWS.find(([id]) => id === view)?.[1]}</strong>
            </span>
            <div className={s.controls}>
              <nav className={s.segment} aria-label="Date range">
                {INSIGHT_RANGES.map((r) => (
                  <Link key={r} href={`/admin/insights?range=${r}`} scroll={false} aria-current={r === summary.range ? "page" : undefined}>
                    {r === summary.range && <motion.span layoutId="vv-range" className={s.segmentOn} transition={ease(0, 0.4)} />}
                    <span className="relative">{r} days</span>
                  </Link>
                ))}
              </nav>
              <span className={`${s.chip} ${live || view === "customers" ? "" : s.chipPast}`} role="status">
                <span className={live || view === "customers" ? s.dot : s.dotPast} />
                {live || view === "customers" ? `Updated ${istTime(generatedAt)} IST` : `Viewing ${shortDay(summary.daily[index].day)}`}
              </span>
              <button type="button" className={s.iconBtn} onClick={(e) => spreadLook(`${dark ? "dark" : "light"}${mono ? "" : "-mono"}` as Look, e.currentTarget)} aria-label={mono ? "Use the colourful style" : "Use the plain style"}>
                ◐
              </button>
              <button type="button" className={s.iconBtn} onClick={(e) => spreadLook(`${dark ? "light" : "dark"}${mono ? "-mono" : ""}` as Look, e.currentTarget)} aria-label={`Switch to ${dark ? "light" : "dark"} theme`}>
                {dark ? "☀" : "☾"}
              </button>
            </div>
          </div>
          <div className={`${s.glass} ${s.viewTabs}`}>{viewButtons("tabs")}</div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={view} className={s.view} initial={{ opacity: 0, x: 36 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -36 }} transition={ease(0, 0.28)}>
              {view === "customers" && <CustomersView customers={customers} summary={summary} />}
              {view === "revenue" && <RevenueView daily={daily} totals={totals} />}
              {view === "overview" && (
                <>
          <section className={s.kpis} aria-label="Key figures">
            <KpiTile i={0} label={`Gross sales · ${daily.length}d`} kpi={kpis.grossSales} format={rupees}>
              <Sparkline values={daily.map((d) => d.sales)} color="var(--accent)" />
            </KpiTile>
            <KpiTile i={1} label="Orders" kpi={kpis.orders} format={(n) => Math.round(n).toLocaleString("en-IN")}>
              <Sparkline values={daily.map((d) => d.orders)} color="var(--accent-3)" />
            </KpiTile>
            <KpiTile i={2} label="Average order" kpi={kpis.averageOrder} format={rupees}>
              <MiniBars values={daily.slice(-12).map((d) => (d.orders ? d.sales / d.orders : 0))} />
            </KpiTile>
            <RingTile i={3} label="Collected" value={kpis.collectedShare} hint="of gross sales paid" color="var(--accent-2)" />
            <RingTile i={4} label="Returning customers" value={kpis.returningShare} hint={`${kpis.customers.toLocaleString("en-IN")} customers`} color="var(--accent-4)" />
          </section>

          <section className={s.grid}>
            <div className={`${s.glass} ${s.card} ${s.span2}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Sales &amp; orders</span>
                <span className={s.legend}>
                  <span>
                    <i className={s.swatch} style={{ background: "var(--accent)" }} />
                    Gross sales
                  </span>
                  <span>
                    <i className={s.swatch} style={{ background: "var(--accent-3)" }} />
                    Orders
                  </span>
                </span>
              </div>
              <SalesChart daily={summary.daily} index={index} />
            </div>

            <div className={`${s.glass} ${s.card}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Order pipeline</span>
                <span className={s.pill}>{daily.length}d</span>
              </div>
              <Bars rows={totals.byStatus.map((r) => ({ ...r, label: STATUS_LABEL[r.label] ?? r.label }))} />
            </div>

            <div className={`${s.glass} ${s.card}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Sales by state</span>
              </div>
              <Donut shares={totals.byState} />
            </div>

            <div className={`${s.glass} ${s.card}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Top products</span>
                <span className={s.muted} style={{ fontSize: 11.5 }}>
                  by sales
                </span>
              </div>
              <TopProducts rows={totals.topProducts} />
            </div>

            <div className={`${s.glass} ${s.card}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Recent activity</span>
                <Link href="/admin?tab=orders" className={s.muted} style={{ fontSize: 11.5 }}>
                  View all →
                </Link>
              </div>
              <Activity items={items} />
            </div>

            <div className={`${s.glass} ${s.card} ${s.span2}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Sales mix</span>
              </div>
              <SplitBar title="Channel" shares={totals.byChannel} />
              <div className="mt-4" />
              <SplitBar title="Payment" shares={totals.byPayment} />
              <div className={`${s.hourNote} mb-2 mt-5`}>Orders by hour of the day</div>
              <HourStrip hourly={totals.hourly} />
              <div className={`${s.hourNote} mt-1 flex justify-between`}>
                <span>00:00</span>
                <span>12:00</span>
                <span>23:00</span>
              </div>
            </div>
          </section>

                </>
              )}
            </motion.div>
          </AnimatePresence>

          {view !== "customers" && <Timeline daily={summary.daily} index={index} onChange={(i) => setAsOf(i >= last ? null : summary.daily[i].day)} />}
          <p className={s.note}>
            Gross sales = orders not cancelled and not test-mode payments. Collected = the part already paid. Test orders (SMOKE TEST) are excluded.
            {!live && view !== "customers" && " Earlier days count the orders placed up to that day, with the status they have now."}
            {truncated && " Showing the most recent 20,000 orders only."}
          </p>
        </main>
      </div>
    </div>
  );
}

function Delta({ kpi }: { kpi: Kpi }) {
  if (kpi.change === null) return <span className={`${s.delta} ${s.muted}`}>no prior data</span>;
  const up = kpi.change >= 0;
  return (
    <span className={`${s.delta} ${up ? s.up : s.down}`}>
      {up ? "▲" : "▼"} {Math.abs(kpi.change * 100).toFixed(1)}% <span className={s.muted}>vs prev.</span>
    </span>
  );
}

function KpiTile({ i, label, kpi, format, children }: { i: number; label: string; kpi: Kpi; format: (n: number) => string; children: React.ReactNode }) {
  const ease = useEase();
  return (
    <motion.div className={`${s.glass} ${s.kpi}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={ease(i * 0.06, 0.5)}>
      <span className={s.kpiLabel}>{label}</span>
      <div className={s.kpiRow}>
        <span className={s.kpiValue}>
          <RollingNumber value={kpi.value} format={format} delay={i * 60} />
        </span>
        {children}
      </div>
      <Delta kpi={kpi} />
    </motion.div>
  );
}

function RingTile({ i, label, value, hint, color }: { i: number; label: string; value: number; hint: string; color: string }) {
  const ease = useEase();
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <motion.div className={`${s.glass} ${s.kpi}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={ease(i * 0.06, 0.5)}>
      <span className={s.kpiLabel}>{label}</span>
      <div className={s.kpiRow}>
        <span className={s.kpiValue}>
          <RollingNumber value={value} format={pct} delay={i * 60} />
        </span>
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
          <circle cx="20" cy="20" r={r} fill="none" stroke="var(--faint)" strokeWidth="5" />
          <motion.circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value), opacity: value > 0 ? 1 : 0 }} transition={ease(0.2 + i * 0.06, 1.1)} transform="rotate(-90 20 20)" />
        </svg>
      </div>
      <span className={`${s.delta} ${s.muted}`}>{hint}</span>
    </motion.div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const ease = useEase();
  const w = 76;
  const h = 30;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${i ? "L" : "M"}${(i / Math.max(1, values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <motion.path d={pts} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={ease(0.3, 1.2)} />
    </svg>
  );
}

function MiniBars({ values }: { values: number[] }) {
  const ease = useEase();
  const max = Math.max(1, ...values);
  return (
    <svg width="76" height="30" viewBox="0 0 76 30" aria-hidden>
      {values.map((v, i) => {
        const bh = Math.max(2, (v / max) * 28);
        return <motion.rect key={i} x={i * 6.4} width="4" rx="1.5" fill="var(--accent-5)" opacity={0.5 + (0.5 * i) / values.length} initial={{ height: 0, y: 30 }} animate={{ height: bh, y: 30 - bh }} transition={ease(0.3 + i * 0.03, 0.5)} />;
      })}
    </svg>
  );
}

/** Daily sales and orders. The lines are drawn up to `index`; the playhead and its label ride along the tip. */
function SalesChart({ daily, index }: { daily: DayPoint[]; index: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const tip = useTween(index, 1300, 150);
  const W = 720;
  const H = 240;
  const pad = { l: 44, r: 36, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxSales = Math.max(100, ...daily.map((d) => d.sales));
  const maxOrders = Math.max(1, ...daily.map((d) => d.orders));
  const x = (i: number) => pad.l + (daily.length <= 1 ? iw / 2 : (i / (daily.length - 1)) * iw);

  const { area, line, orders, sp, op } = useMemo(() => {
    const sp = daily.map((d, i) => [x(i), pad.t + ih - (d.sales / maxSales) * ih] as [number, number]);
    const op = daily.map((d, i) => [x(i), pad.t + ih - (d.orders / maxOrders) * ih] as [number, number]);
    const l = smoothPath(sp);
    return { sp, op, line: l, area: `${l} L${x(daily.length - 1)},${pad.t + ih} L${x(0)},${pad.t + ih} Z`, orders: smoothPath(op) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily, maxSales, maxOrders]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.ceil(daily.length / 8);
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / iw) * (daily.length - 1));
    setHover(Math.min(index, Math.max(0, i)));
  };
  // a shorter range can arrive while the tip is still further right
  const drawn = Math.min(tip, daily.length - 1);
  const at = hover === null ? drawn : Math.min(hover, daily.length - 1);
  const h = daily[Math.round(at)];
  const px = x(at);

  return (
    <div className={s.chartWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Daily gross sales and orders" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="vv-sales-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <clipPath id="vv-drawn">
            <rect x="0" y="0" width={x(drawn)} height={H} />
          </clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih * (1 - t)} y2={pad.t + ih * (1 - t)} stroke="var(--faint)" />
            <text x={pad.l - 8} y={pad.t + ih * (1 - t) + 4} textAnchor="end" fontSize="10" fill="var(--muted)">
              {compactRupees(maxSales * t)}
            </text>
            <text x={W - pad.r + 8} y={pad.t + ih * (1 - t) + 4} fontSize="10" fill="var(--muted)">
              {Math.round(maxOrders * t)}
            </text>
          </g>
        ))}
        {daily.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">
              {shortDay(d.day)}
            </text>
          ) : null,
        )}
        <g clipPath="url(#vv-drawn)">
          <path d={area} fill="url(#vv-sales-fill)" />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.2" />
          <path d={orders} fill="none" stroke="var(--accent-3)" strokeWidth="1.6" strokeDasharray="4 4" />
        </g>
        <line x1={px} x2={px} y1={pad.t} y2={pad.t + ih} stroke="var(--muted)" strokeDasharray={hover === null ? undefined : "3 3"} />
        <circle cx={px} cy={curveY(sp, at)} r="4.5" fill="var(--accent)" stroke="var(--panel-strong)" strokeWidth="2" />
        <circle cx={px} cy={curveY(op, at)} r="3.5" fill="var(--accent-3)" />
      </svg>
      {h && (
        <div className={s.tooltip} style={{ left: `${(px / W) * 100}%`, transform: `translateX(${at > (daily.length - 1) * 0.6 ? "calc(-100% - 12px)" : "12px"})` }}>
          <div className={s.muted}>{shortDay(h.day)}</div>
          <div>
            <i className={s.swatch} style={{ background: "var(--accent)" }} />
            {formatPrice(h.sales)}
          </div>
          <div>
            <i className={s.swatch} style={{ background: "var(--accent-3)" }} />
            {h.orders} order{h.orders === 1 ? "" : "s"}
          </div>
        </div>
      )}
    </div>
  );
}

function Bars({ rows }: { rows: Share[] }) {
  const ease = useEase();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      {rows.map((r, i) => (
        <div key={r.label} className={s.barRow}>
          <span className={s.ellipsis}>{r.label}</span>
          <span className={s.barTrack}>
            <motion.span className={`${s.barFill} block`} style={{ background: r.label === "Cancelled" ? "var(--down)" : PALETTE[i % PALETTE.length] }} initial={{ width: "0%" }} animate={{ width: `${(r.value / max) * 100}%` }} transition={ease(0.25 + i * 0.05)} />
          </span>
          <span className={s.num}>
            <RollingNumber value={r.value} format={(n) => String(Math.round(n))} />
          </span>
        </div>
      ))}
    </div>
  );
}

function Donut({ shares }: { shares: Share[] }) {
  const ease = useEase();
  const total = shares.reduce((a, b) => a + b.value, 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  const starts = shares.map((_, i) => shares.slice(0, i).reduce((a, b) => a + b.value, 0));
  if (total === 0) return <p className={s.muted} style={{ fontSize: 12.5 }}>No sales in this period.</p>;
  return (
    <div className="flex items-center gap-4">
      <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden className="flex-none">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--faint)" strokeWidth="14" />
        {shares.map((sh, i) => {
          const len = Math.max(0.01, (sh.value / total) * c - 2);
          return (
            <motion.circle key={i} cx="60" cy="60" r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="14" initial={{ strokeDasharray: `0.01px ${c}px`, strokeDashoffset: 0 }} animate={{ strokeDasharray: `${len}px ${c}px`, strokeDashoffset: -(starts[i] / total) * c }} transition={ease(0.35, 1.2)} transform="rotate(-90 60 60)" />
          );
        })}
        <foreignObject x="20" y="44" width="80" height="20">
          <div className={s.donutTotal}>
            <RollingNumber value={total} format={compactRupees} />
          </div>
        </foreignObject>
        <text x="60" y="74" textAnchor="middle" fontSize="9" fill="var(--muted)">
          total
        </text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-[12px]">
        <AnimatePresence initial={false} mode="popLayout">
          {shares.map((sh, i) => (
            <motion.li key={sh.label} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={ease(0, 0.35)} className="flex items-center justify-between gap-2">
              <span className={s.ellipsis}>
                <i className={s.swatch} style={{ background: PALETTE[i % PALETTE.length] }} />
                {sh.label}
              </span>
              <span className={s.num}>{pct(sh.value / total)}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function TopProducts({ rows }: { rows: InsightTotals["topProducts"] }) {
  const ease = useEase();
  if (!rows.length) return <p className={s.muted} style={{ fontSize: 12.5 }}>No sales in this period.</p>;
  const max = Math.max(1, ...rows.map((r) => r.sales));
  return (
    <div className={s.list}>
      <AnimatePresence initial={false} mode="popLayout">
        {rows.map((p, i) => (
          <motion.div key={p.name} layout="position" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={ease(0, 0.4)} className={s.listItem} style={{ display: "block" }}>
            <div className="flex justify-between gap-2">
              <span className={s.ellipsis}>{p.name}</span>
              <span className={s.num}>{rupees(p.sales)}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className={s.barTrack} style={{ flex: 1, height: 5 }}>
                <motion.span className={`${s.barFill} block`} style={{ background: PALETTE[i % PALETTE.length] }} initial={{ width: "0%" }} animate={{ width: `${(p.sales / max) * 100}%` }} transition={ease(0.3 + i * 0.07)} />
              </span>
              <span className={s.muted} style={{ fontSize: 10.5 }}>
                {p.quantity} sold
              </span>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function Activity({ items }: { items: ActivityItem[] }) {
  const ease = useEase();
  if (!items.length) return <p className={s.muted} style={{ fontSize: 12.5 }}>Nothing yet.</p>;
  return (
    <div className={s.list}>
      <AnimatePresence mode="popLayout">
        {items.map((a, i) => (
          <motion.div key={`${a.kind}-${a.id}`} layout="position" initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} transition={ease(i * 0.05, 0.45)}>
            <Link href={a.kind === "order" ? `/admin/orders/${a.id}` : "/admin?tab=enquiries"} className={s.listItem}>
              <span className={s.avatar} style={{ background: a.kind === "order" ? PALETTE[a.id.charCodeAt(a.id.length - 1) % PALETTE.length] : "var(--muted)" }}>
                {initials(a.detail || a.title).slice(0, 1)}
              </span>
              <span className={s.grow}>
                <span className={`${s.ellipsis} block font-medium`}>{a.title}</span>
                <span className={`${s.ellipsis} block ${s.muted}`} style={{ fontSize: 11 }}>
                  {[a.detail, istDateTime(a.at)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-right">
                {a.amount !== undefined && <span className={`${s.num} block`}>{rupees(a.amount)}</span>}
                <span className={s.pill}>{STATUS_LABEL[a.status] ?? a.status.replace("_", " ")}</span>
              </span>
            </Link>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function SplitBar({ title, shares }: { title: string; shares: Share[] }) {
  const ease = useEase();
  const total = shares.reduce((a, b) => a + b.value, 0);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[12px]">
        <span className={s.muted}>{title}</span>
        <span className={s.legend}>
          {shares.map((sh, i) => (
            <span key={sh.label}>
              <i className={s.swatch} style={{ background: PALETTE[(i + 2) % PALETTE.length] }} />
              {sh.label} · {total ? pct(sh.value / total) : "—"}
            </span>
          ))}
        </span>
      </div>
      <div className="flex h-3 gap-1 overflow-hidden rounded-full" style={{ background: "var(--faint)" }}>
        {shares.map((sh, i) => (
          <motion.span key={sh.label} className={s.barFill} style={{ background: PALETTE[(i + 2) % PALETTE.length] }} initial={{ width: "0%" }} animate={{ width: `${total ? (sh.value / total) * 100 : 0}%` }} transition={ease(0.3 + i * 0.1)} title={`${sh.label}: ${formatPrice(sh.value)}`} />
        ))}
      </div>
    </div>
  );
}

function HourStrip({ hourly }: { hourly: number[] }) {
  const ease = useEase();
  const max = Math.max(1, ...hourly);
  return (
    <div className={s.hours} role="img" aria-label="Orders by hour of day, IST">
      {hourly.map((v, h) => (
        <motion.span key={h} className={s.hour} style={{ opacity: 0.25 + (0.75 * v) / max }} initial={{ height: "0%" }} animate={{ height: `${Math.max(8, (v / max) * 100)}%` }} transition={ease(0.4 + h * 0.02, 0.5)} title={`${String(h).padStart(2, "0")}:00 — ${v} order${v === 1 ? "" : "s"}`} />
      ))}
    </div>
  );
}
