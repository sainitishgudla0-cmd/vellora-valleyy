"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { formatPrice } from "@/lib/format";
import { INSIGHT_RANGES, compactRupees, istDateTime, istTime, shortDay, type InsightSummary, type Kpi, type Share } from "@/lib/ops/insights";
import type { ActivityItem } from "@/lib/ops/insights-data";
import s from "./insights.module.css";
import { useInsightsTheme, writeTheme } from "./theme";

const PALETTE = ["var(--accent)", "var(--accent-2)", "var(--accent-3)", "var(--accent-4)", "var(--accent-5)"];
const STATUS_LABEL: Record<string, string> = {
  pending_confirmation: "To confirm",
  awaiting_payment: "Awaiting payment",
  confirmed: "Confirmed",
  paid: "Paid",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const rupees = (paise: number) => (paise >= 10_000_000 ? compactRupees(paise) : formatPrice(Math.round(paise / 100) * 100));
const whole = (n: number) => Math.round(n).toLocaleString("en-IN");
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export interface InsightsDashboardProps {
  summary: InsightSummary;
  activity: ActivityItem[];
  truncated: boolean;
  identity: string;
  generatedAt: string;
}

export function InsightsDashboard({ summary, activity, truncated, identity, generatedAt }: InsightsDashboardProps) {
  const theme = useInsightsTheme();
  const toggle = () => writeTheme(theme === "dark" ? "light" : "dark");
  const { kpis, daily } = summary;
  const updated = `${istTime(generatedAt)} IST`;

  return (
    <div className={s.root} data-theme={theme} data-testid="admin-insights">
      <div className={s.layout}>
        <aside className={`${s.glass} ${s.sidebar}`}>
          <div className={s.sideInner}>
            <div className={s.brand}>
              <span className={s.logo}>VV</span> Velora Valley
            </div>
            <span className={s.navLabel}>Insights</span>
            <span className={`${s.navItem} ${s.navActive}`} aria-current="page">
              Overview <span className={s.dot} />
            </span>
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
              <div className="[overflow-wrap:anywhere]">{identity}</div>
              <div className="mt-1">Times in IST</div>
            </div>
          </div>
        </aside>

        <main className={s.main}>
          <div className={`${s.glass} ${s.topbar}`}>
            <span className={s.crumbs}>
              <Link href="/admin">Admin</Link> / <strong>Insights</strong>
            </span>
            <div className={s.controls}>
              <nav className={s.segment} aria-label="Date range">
                {INSIGHT_RANGES.map((r) => (
                  <Link key={r} href={`/admin/insights?range=${r}`} aria-current={r === summary.range ? "page" : undefined}>
                    {r} days
                  </Link>
                ))}
              </nav>
              <span className={`${s.chip} ${s.hideSm}`}>
                <span className={s.dot} /> Updated {updated}
              </span>
              <button type="button" className={s.iconBtn} onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
                {theme === "dark" ? "☀" : "☾"}
              </button>
            </div>
          </div>

          <section className={s.kpis} aria-label="Key figures">
            <KpiTile label={`Gross sales · ${summary.range}d`} kpi={kpis.grossSales} format={rupees}>
              <Sparkline values={daily.map((d) => d.sales)} color="var(--accent)" />
            </KpiTile>
            <KpiTile label="Orders" kpi={kpis.orders} format={whole}>
              <Sparkline values={daily.map((d) => d.orders)} color="var(--accent-3)" />
            </KpiTile>
            <KpiTile label="Average order" kpi={kpis.averageOrder} format={rupees}>
              <MiniBars values={daily.slice(-12).map((d) => (d.orders ? d.sales / d.orders : 0))} />
            </KpiTile>
            <RingTile label="Collected" value={kpis.collectedShare} hint="of gross sales paid" color="var(--accent-2)" />
            <RingTile label="Returning customers" value={kpis.returningShare} hint={`${kpis.customers.toLocaleString("en-IN")} customers`} color="var(--accent-4)" />
          </section>

          <section className={s.grid}>
            <div className={`${s.glass} ${s.card} ${s.wChart} ${s.fadeIn}`}>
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
              <SalesChart daily={daily} />
            </div>

            <div className={`${s.glass} ${s.card} ${s.wSide} ${s.fadeIn}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Order pipeline</span>
                <span className={s.pill}>{summary.range}d</span>
              </div>
              <Bars rows={summary.byStatus.map((r) => ({ ...r, label: STATUS_LABEL[r.label] ?? r.label }))} />
            </div>

            <div className={`${s.glass} ${s.card} ${s.wSide} ${s.fadeIn}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Sales by state</span>
              </div>
              <Donut shares={summary.byState} />
            </div>

            <div className={`${s.glass} ${s.card} ${s.wProducts} ${s.fadeIn}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Top products</span>
                <span className={s.muted} style={{ fontSize: 11.5 }}>
                  by sales
                </span>
              </div>
              <TopProducts rows={summary.topProducts} />
            </div>

            <div className={`${s.glass} ${s.card} ${s.wActivity} ${s.fadeIn}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Recent activity</span>
                <Link href="/admin?tab=orders" className={s.muted} style={{ fontSize: 11.5 }}>
                  View all →
                </Link>
              </div>
              <Activity items={activity} today={shortDate(generatedAt)} />
            </div>

            <div className={`${s.glass} ${s.card} ${s.wMix} ${s.fadeIn}`}>
              <div className={s.cardHead}>
                <span className={s.cardTitle}>Sales mix</span>
              </div>
              <div className={s.mix}>
                <SplitBar title="Channel" shares={summary.byChannel} />
                <SplitBar title="Payment" shares={summary.byPayment} />
              </div>
            </div>
          </section>

          <div className={`${s.glass} ${s.strip}`}>
            <span className={s.chip}>Orders by hour</span>
            <HourStrip hourly={summary.hourly} />
            <span className={s.chip}>
              {shortDay(summary.from)} – {shortDay(summary.to)}
            </span>
          </div>
          <p className={s.note}>
            Gross sales = orders not cancelled and not test-mode payments. Collected = the part already paid. Test orders (SMOKE TEST) are excluded.
            {truncated && " Showing the most recent 20,000 orders only."}
          </p>
        </main>
      </div>
    </div>
  );
}

/** Staggers an entrance animation: item `i` starts `step` ms after the one before it. */
const delay = (i: number, step: number) => ({ animationDelay: `${250 + i * step}ms` });

function Delta({ kpi }: { kpi: Kpi }) {
  if (kpi.change === null) return <span className={`${s.delta} ${s.muted}`}>no prior data</span>;
  const up = kpi.change >= 0;
  return (
    <span className={`${s.delta} ${up ? s.up : s.down}`}>
      {up ? "▲" : "▼"} {Math.abs(kpi.change * 100).toFixed(1)}% <span className={s.muted}>vs prev.</span>
    </span>
  );
}

/** Counts up from zero when it appears. Screen readers and reduced-motion users get the final figure straight away. */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / 1100);
      setShown(t === 1 ? value : value * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <span className={s.kpiValue}>
      <span aria-hidden>{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

function KpiTile({ label, kpi, format, children }: { label: string; kpi: Kpi; format: (n: number) => string; children: React.ReactNode }) {
  return (
    <div className={`${s.glass} ${s.kpi} ${s.fadeIn}`}>
      <span className={s.kpiLabel}>{label}</span>
      <div className={s.kpiRow}>
        <CountUp value={kpi.value} format={format} />
        {children}
      </div>
      <Delta kpi={kpi} />
    </div>
  );
}

function RingTile({ label, value, hint, color }: { label: string; value: number; hint: string; color: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <div className={`${s.glass} ${s.kpi} ${s.fadeIn}`}>
      <span className={s.kpiLabel}>{label}</span>
      <div className={s.kpiRow}>
        <CountUp value={value} format={pct} />
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
          <circle cx="20" cy="20" r={r} fill="none" stroke="var(--faint)" strokeWidth="5" />
          <circle cx="20" cy="20" r={r} fill="none" className={s.sweep} stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} transform="rotate(-90 20 20)" />
        </svg>
      </div>
      <span className={`${s.delta} ${s.muted}`}>{hint}</span>
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 76;
  const h = 30;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <polyline className={s.reveal} points={pts} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <svg width="76" height="30" viewBox="0 0 76 30" aria-hidden>
      {values.map((v, i) => {
        const bh = Math.max(2, (v / max) * 28);
        return <rect key={i} className={s.growY} style={delay(i, 35)} x={i * 6.4} y={30 - bh} width="4" height={bh} rx="1.5" fill="var(--accent-5)" opacity={0.5 + (0.5 * i) / values.length} />;
      })}
    </svg>
  );
}

function SalesChart({ daily }: { daily: InsightSummary["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at its real pixel width, so the height stays fixed and the labels stay readable at every screen size.
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(240, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 270;
  const pad = { l: 44, r: 36, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxSales = Math.max(100, ...daily.map((d) => d.sales));
  const maxOrders = Math.max(1, ...daily.map((d) => d.orders));
  const x = (i: number) => pad.l + (daily.length <= 1 ? iw / 2 : (i / (daily.length - 1)) * iw);
  const ys = (v: number) => pad.t + ih - (v / maxSales) * ih;
  const yo = (v: number) => pad.t + ih - (v / maxOrders) * ih;

  const { area, line, orders } = useMemo(() => {
    const smooth = (pts: [number, number][]) =>
      pts.reduce((acc, [px, py], i) => {
        if (i === 0) return `M${px},${py}`;
        const [qx, qy] = pts[i - 1];
        const cx = (qx + px) / 2;
        return `${acc} C${cx},${qy} ${cx},${py} ${px},${py}`;
      }, "");
    const sp = daily.map((d, i) => [x(i), ys(d.sales)] as [number, number]);
    const op = daily.map((d, i) => [x(i), yo(d.orders)] as [number, number]);
    const l = smooth(sp);
    return { line: l, area: `${l} L${x(daily.length - 1)},${pad.t + ih} L${x(0)},${pad.t + ih} Z`, orders: smooth(op) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily, maxSales, maxOrders, W]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.ceil(daily.length / Math.max(3, Math.min(8, Math.floor(iw / 58))));
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / iw) * (daily.length - 1));
    setHover(Math.min(daily.length - 1, Math.max(0, i)));
  };
  const h = hover !== null ? daily[hover] : null;

  return (
    <div className={s.chartWrap} ref={wrap}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="block" role="img" aria-label="Daily gross sales and orders" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="vv-sales-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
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
        <g className={s.reveal}>
          <path d={area} fill="url(#vv-sales-fill)" />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.2" />
          <path d={orders} fill="none" stroke="var(--accent-3)" strokeWidth="1.6" strokeDasharray="4 4" />
        </g>
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--muted)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={ys(h.sales)} r="4.5" fill="var(--accent)" stroke="var(--panel-strong)" strokeWidth="2" />
            <circle cx={x(hover)} cy={yo(h.orders)} r="3.5" fill="var(--accent-3)" />
          </g>
        )}
      </svg>
      {hover !== null && h && (
        <div className={s.tooltip} style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% + 12px), calc(100% - 150px))` }}>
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
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={s.fill}>
      {rows.map((r, i) => (
        <div key={r.label} className={s.barRow}>
          <span className={s.ellipsis}>{r.label}</span>
          <span className={s.barTrack}>
            <span className={s.barFill} style={{ ...delay(i, 60), display: "block", width: `${(r.value / max) * 100}%`, background: r.label === "Cancelled" ? "var(--down)" : PALETTE[i % PALETTE.length] }} />
          </span>
          <span className={s.num}>{r.value}</span>
        </div>
      ))}
    </div>
  );
}

function Donut({ shares }: { shares: Share[] }) {
  const total = shares.reduce((a, b) => a + b.value, 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  const starts = shares.map((_, i) => shares.slice(0, i).reduce((a, b) => a + b.value, 0));
  if (total === 0) return <p className={s.muted} style={{ fontSize: 12.5 }}>No sales in this period.</p>;
  return (
    <div className={s.donut}>
      <svg width="136" height="136" viewBox="0 0 120 120" aria-hidden className="flex-none">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--faint)" strokeWidth="14" />
        {shares.map((sh, i) => {
          const len = (sh.value / total) * c;
          return (
            <circle key={sh.label} className={s.sweep} style={delay(i, 90)} cx="60" cy="60" r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="14" strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-(starts[i] / total) * c} transform="rotate(-90 60 60)" />
          );
        })}
        <text x="60" y="57" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--text)">
          {compactRupees(total)}
        </text>
        <text x="60" y="72" textAnchor="middle" fontSize="9" fill="var(--muted)">
          total
        </text>
      </svg>
      <ul className={s.donutLegend}>
        {shares.map((sh, i) => (
          <li key={sh.label} className="flex items-center justify-between gap-2">
            <span className={s.ellipsis}>
              <i className={s.swatch} style={{ background: PALETTE[i % PALETTE.length] }} />
              {sh.label}
            </span>
            <span className={s.num}>{pct(sh.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TopProducts({ rows }: { rows: InsightSummary["topProducts"] }) {
  if (!rows.length) return <p className={s.muted} style={{ fontSize: 12.5 }}>No sales in this period.</p>;
  const max = Math.max(1, ...rows.map((r) => r.sales));
  return (
    <div className={`${s.list} ${s.fill}`}>
      {rows.map((p, i) => (
        <div key={p.name} className={`${s.listItem} ${s.slideIn}`} style={{ ...delay(i, 60), display: "block" }}>
          <div className="flex justify-between gap-2">
            <span className={s.ellipsis}>{p.name}</span>
            <span className={s.num}>{rupees(p.sales)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className={s.barTrack} style={{ flex: 1, height: 5 }}>
              <span className={s.barFill} style={{ ...delay(i, 80), display: "block", width: `${(p.sales / max) * 100}%`, background: PALETTE[i % PALETTE.length] }} />
            </span>
            <span className={s.muted} style={{ fontSize: 10.5 }}>
              {p.quantity} sold
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** "30 Dec" from "30 Dec, 15:45" (IST). */
const shortDate = (iso: string) => istDateTime(iso).split(", ")[0];

function Activity({ items, today }: { items: ActivityItem[]; today: string }) {
  if (!items.length) return <p className={s.muted} style={{ fontSize: 12.5 }}>Nothing yet.</p>;
  return (
    <div className={`${s.list} ${s.fill}`}>
      {items.map((a, i) => {
        const initials = (a.detail || a.title).slice(0, 2).toUpperCase();
        const when = shortDate(a.at) === today ? istTime(a.at) : shortDate(a.at);
        const body = (
          <>
            <span className={s.avatar} style={{ background: a.kind === "order" ? PALETTE[i % PALETTE.length] : "var(--muted)" }}>
              {initials}
            </span>
            <span className={s.grow}>
              <span className="flex items-center justify-between gap-2">
                <span className={`${s.ellipsis} font-medium`}>{a.title}</span>
                {a.amount !== undefined && <span className={s.num}>{rupees(a.amount)}</span>}
              </span>
              <span className="mt-0.5 flex items-center justify-between gap-2">
                <span className={`${s.ellipsis} ${s.muted}`} style={{ fontSize: 11 }}>
                  {[a.detail, when].filter(Boolean).join(" · ")}
                </span>
                <span className={s.pill}>{STATUS_LABEL[a.status] ?? a.status.replace("_", " ")}</span>
              </span>
            </span>
          </>
        );
        return a.kind === "order" ? (
          <Link key={`${a.kind}-${a.id}`} href={`/admin/orders/${a.id}`} className={`${s.listItem} ${s.slideIn}`} style={delay(i, 60)}>
            {body}
          </Link>
        ) : (
          <Link key={`${a.kind}-${a.id}`} href="/admin?tab=enquiries" className={`${s.listItem} ${s.slideIn}`} style={delay(i, 60)}>
            {body}
          </Link>
        );
      })}
    </div>
  );
}

function SplitBar({ title, shares }: { title: string; shares: Share[] }) {
  const total = shares.reduce((a, b) => a + b.value, 0);
  const color = (i: number) => PALETTE[(i + 2) % PALETTE.length];
  return (
    <div>
      <div className={`${s.muted} mb-2 text-[12px]`}>{title}</div>
      <div className="flex h-3 gap-1 overflow-hidden rounded-full" style={{ background: "var(--faint)" }}>
        {total > 0 && shares.map((sh, i) => (sh.value > 0 ? <span key={sh.label} className={s.barFill} style={{ width: `${(sh.value / total) * 100}%`, background: color(i) }} title={`${sh.label}: ${formatPrice(sh.value)}`} /> : null))}
      </div>
      <ul className="mt-2.5 space-y-1.5 text-[12px]">
        {shares.map((sh, i) => (
          <li key={sh.label} className="flex items-center justify-between gap-2">
            <span>
              <i className={s.swatch} style={{ background: color(i) }} />
              {sh.label}
            </span>
            <span className={s.num}>
              <span className={`${s.muted} mr-2`}>{rupees(sh.value)}</span>
              {total ? pct(sh.value / total) : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HourStrip({ hourly }: { hourly: number[] }) {
  const max = Math.max(1, ...hourly);
  return (
    <div className={s.hours} role="img" aria-label="Orders by hour of day, IST">
      {hourly.map((v, h) => (
        <span key={h} className={s.hour} style={{ ...delay(h, 25), height: `${Math.max(8, (v / max) * 100)}%`, opacity: 0.25 + (0.75 * v) / max }} title={`${String(h).padStart(2, "0")}:00 — ${v} order${v === 1 ? "" : "s"}`} />
      ))}
    </div>
  );
}
