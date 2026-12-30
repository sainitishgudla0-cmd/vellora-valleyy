/**
 * Admin insights: pure aggregation of order rows into the numbers the `/admin/insights` dashboard shows.
 * No I/O and no Prisma import, so it is unit-tested directly (`tests/unit/insights.test.ts`); the loader lives in
 * `insights-data.ts`. Money is paise throughout. Days and hours are bucketed in IST (UTC+05:30, no DST).
 *
 * Definitions (shown on the page too, so staff read the same numbers the same way):
 *   gross sales   sum of `total` of orders that are not cancelled and not mock-paid test payments
 *   collected     the part of gross sales whose payment is `paid` (refunded/failed/unpaid excluded)
 *   returning     customers (by e-mail) in the period who had an order before the period started
 */

export const INSIGHT_RANGES = [7, 30, 90] as const;
export type InsightRange = (typeof INSIGHT_RANGES)[number];

export function parseRange(raw: string | undefined): InsightRange {
  const n = Number(raw);
  return (INSIGHT_RANGES as readonly number[]).includes(n) ? (n as InsightRange) : 30;
}

export interface InsightOrderRow {
  id: string;
  number: string;
  createdAt: Date;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentMode: string | null;
  customerName: string;
  email: string;
  city: string;
  state: string;
  total: number;
  businessAccountId: string | null;
  items: { productName: string; quantity: number; lineTotal: number }[];
}

export interface DayPoint {
  /** YYYY-MM-DD in IST */
  day: string;
  sales: number;
  orders: number;
}
export interface Share {
  label: string;
  value: number;
}
export interface Kpi {
  value: number;
  previous: number;
  /** fractional change vs the previous period; null when the previous period was 0 */
  change: number | null;
}
/** Everything the panels show, for a period or for the part of it up to one day. */
export interface InsightTotals {
  kpis: {
    grossSales: Kpi;
    orders: Kpi;
    averageOrder: Kpi;
    /** 0..1 share of gross sales already collected */
    collectedShare: number;
    /** 0..1 share of the period's customers who had ordered before */
    returningShare: number;
    customers: number;
  };
  byStatus: Share[];
  byState: Share[];
  byChannel: Share[];
  byPayment: Share[];
  topProducts: { name: string; quantity: number; sales: number }[];
  /** orders per IST hour of day (24 values) in the period */
  hourly: number[];
}
export interface InsightSummary extends InsightTotals {
  range: InsightRange;
  from: string;
  to: string;
  daily: DayPoint[];
}
export interface InsightFrame extends InsightTotals {
  /** YYYY-MM-DD in IST: the last day this frame includes */
  day: string;
  /** newest orders placed up to that day */
  recent: { id: string; number: string; name: string; city: string; status: string; total: number; at: string }[];
}
export interface CustomerRow {
  key: string;
  name: string;
  city: string;
  state: string;
  wholesale: boolean;
  returning: boolean;
  orders: number;
  spend: number;
  unpaid: number;
  lastAt: string;
  /** spend per equal slice of the period (at most 30) */
  activity: number[];
  recent: { id: string; number: string; status: string; total: number; at: string }[];
}

export const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? "";

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function istDay(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
export function istHour(d: Date): number {
  return new Date(d.getTime() + IST_OFFSET_MS).getUTCHours();
}
/** Start of the IST day containing `d`, as a UTC instant. */
export function istDayStart(d: Date): Date {
  const shifted = d.getTime() + IST_OFFSET_MS;
  return new Date(shifted - (shifted % DAY_MS) - IST_OFFSET_MS);
}

/** The current period is the last `range` IST days including today; the previous period is the `range` days before. */
export function periodBounds(now: Date, range: InsightRange) {
  const end = new Date(istDayStart(now).getTime() + DAY_MS);
  const start = new Date(end.getTime() - range * DAY_MS);
  const previousStart = new Date(start.getTime() - range * DAY_MS);
  return { previousStart, start, end };
}

/** Counts toward sales: not cancelled and not a mock (test-mode) payment. */
export function countsAsSale(o: Pick<InsightOrderRow, "status" | "paymentMode">): boolean {
  return o.status !== "cancelled" && o.paymentMode !== "mock";
}

function kpi(value: number, previous: number): Kpi {
  return { value, previous, change: previous === 0 ? null : (value - previous) / previous };
}

function topShares(map: Map<string, number>, limit: number, otherLabel = "Other"): Share[] {
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const head = sorted.slice(0, limit).map(([label, value]) => ({ label, value }));
  const rest = sorted.slice(limit).reduce((s, [, v]) => s + v, 0);
  return rest > 0 ? [...head, { label: otherLabel, value: rest }] : head;
}

const STATUS_ORDER = ["pending_confirmation", "awaiting_payment", "confirmed", "paid", "dispatched", "delivered", "cancelled"];

/** Running totals for one period: add orders oldest first, then read the dashboard's numbers at any point. */
function periodTotals(earlierCustomers: ReadonlySet<string>) {
  const byStatus = new Map<string, number>(STATUS_ORDER.map((s) => [s, 0]));
  const byState = new Map<string, number>();
  const byChannel = new Map<string, number>([["Retail", 0], ["Wholesale", 0]]);
  const byPayment = new Map<string, number>([["Online", 0], ["Pay on delivery", 0]]);
  const products = new Map<string, { name: string; quantity: number; sales: number }>();
  const hourly = Array.from({ length: 24 }, () => 0);
  const customers = new Set<string>();
  let returning = 0;
  let gross = 0;
  let collected = 0;
  let count = 0;
  const bump = (map: Map<string, number>, key: string, by: number) => map.set(key, (map.get(key) ?? 0) + by);

  return {
    add(o: InsightOrderRow) {
      bump(byStatus, o.status, 1);
      hourly[istHour(o.createdAt)] += 1;
      if (!countsAsSale(o)) return;
      gross += o.total;
      count += 1;
      if (o.paymentStatus === "paid") collected += o.total;
      bump(byState, o.state.trim() || "Unknown", o.total);
      bump(byChannel, o.businessAccountId ? "Wholesale" : "Retail", o.total);
      bump(byPayment, o.paymentMethod === "cod" ? "Pay on delivery" : "Online", o.total);
      const email = o.email.trim().toLowerCase();
      if (!customers.has(email)) {
        customers.add(email);
        if (earlierCustomers.has(email)) returning += 1;
      }
      for (const it of o.items) {
        const p = products.get(it.productName) ?? { name: it.productName, quantity: 0, sales: 0 };
        p.quantity += it.quantity;
        p.sales += it.lineTotal;
        products.set(it.productName, p);
      }
    },
    /** @param previous gross sales and order count of the period to compare with */
    snapshot(previous: { gross: number; count: number }): InsightTotals {
      const avg = count ? Math.round(gross / count) : 0;
      const previousAvg = previous.count ? Math.round(previous.gross / previous.count) : 0;
      return {
        kpis: {
          grossSales: kpi(gross, previous.gross),
          orders: kpi(count, previous.count),
          averageOrder: kpi(avg, previousAvg),
          collectedShare: gross ? collected / gross : 0,
          returningShare: customers.size ? returning / customers.size : 0,
          customers: customers.size,
        },
        byStatus: STATUS_ORDER.map((label) => ({ label, value: byStatus.get(label) ?? 0 })),
        byState: topShares(byState, 4),
        byChannel: [...byChannel.entries()].map(([label, value]) => ({ label, value })),
        byPayment: [...byPayment.entries()].map(([label, value]) => ({ label, value })),
        topProducts: [...products.values()]
          .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name))
          .slice(0, 5)
          .map((p) => ({ ...p })),
        hourly: [...hourly],
      };
    },
  };
}

const oldestFirst = (a: InsightOrderRow, b: InsightOrderRow) => a.createdAt.getTime() - b.createdAt.getTime();

/**
 * @param rows orders created in [previousStart, end) (test orders already excluded)
 * @param earlierCustomers e-mails (lower-case) that ordered before `start`
 */
export function summarizeInsights(rows: InsightOrderRow[], earlierCustomers: ReadonlySet<string>, now: Date, range: InsightRange): InsightSummary {
  const { start, end } = periodBounds(now, range);
  const current = rows.filter((o) => o.createdAt >= start && o.createdAt < end);
  const previousSales = rows.filter((o) => o.createdAt < start && countsAsSale(o));

  const daily = new Map<string, DayPoint>();
  for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) {
    const day = istDay(new Date(t));
    daily.set(day, { day, sales: 0, orders: 0 });
  }
  const totals = periodTotals(earlierCustomers);
  for (const o of current) {
    totals.add(o);
    const point = countsAsSale(o) ? daily.get(istDay(o.createdAt)) : undefined;
    if (point) {
      point.sales += o.total;
      point.orders += 1;
    }
  }
  return {
    range,
    from: istDay(start),
    to: istDay(new Date(end.getTime() - 1)),
    ...totals.snapshot({ gross: previousSales.reduce((s, o) => s + o.total, 0), count: previousSales.length }),
    daily: [...daily.values()],
  };
}

/**
 * One frame per day of the period, for the timeline slider: the numbers from the start of the period to the end of that
 * day, compared with the same number of days of the previous period. The last frame equals `summarizeInsights`.
 * Order status and payment are today's (their history is not replayed): a frame selects orders by the day they were placed.
 */
export function buildTimeline(rows: InsightOrderRow[], earlierCustomers: ReadonlySet<string>, now: Date, range: InsightRange): InsightFrame[] {
  const { previousStart, start } = periodBounds(now, range);
  const sorted = [...rows].sort(oldestFirst);
  const current = sorted.filter((o) => o.createdAt >= start);
  const before = sorted.filter((o) => o.createdAt >= previousStart && o.createdAt < start && countsAsSale(o));
  const totals = periodTotals(earlierCustomers);
  const previous = { gross: 0, count: 0 };
  const frames: InsightFrame[] = [];
  let i = 0;
  let j = 0;
  for (let d = 0; d < range; d++) {
    const dayEnd = start.getTime() + (d + 1) * DAY_MS;
    const previousDayEnd = previousStart.getTime() + (d + 1) * DAY_MS;
    for (; i < current.length && current[i].createdAt.getTime() < dayEnd; i++) totals.add(current[i]);
    for (; j < before.length && before[j].createdAt.getTime() < previousDayEnd; j++) {
      previous.gross += before[j].total;
      previous.count += 1;
    }
    frames.push({
      day: istDay(new Date(dayEnd - 1)),
      ...totals.snapshot(previous),
      recent: current
        .slice(Math.max(0, i - 5), i)
        .reverse()
        .map((o) => ({ id: o.id, number: o.number, name: firstName(o.customerName), city: o.city, status: o.status, total: o.total, at: o.createdAt.toISOString() })),
    });
  }
  return frames;
}

/** Customers of the period by spend (cancelled and test-mode orders excluded). E-mails are used to group and are not returned. */
export function summarizeCustomers(rows: InsightOrderRow[], earlierCustomers: ReadonlySet<string>, now: Date, range: InsightRange, limit = 40): CustomerRow[] {
  const { start, end } = periodBounds(now, range);
  const buckets = Math.min(range, 30);
  const span = (end.getTime() - start.getTime()) / buckets;
  const map = new Map<string, CustomerRow>();
  for (const o of rows.filter((r) => r.createdAt >= start && r.createdAt < end && countsAsSale(r)).sort((a, b) => oldestFirst(b, a))) {
    const email = o.email.trim().toLowerCase();
    let c = map.get(email);
    if (!c) {
      // newest order first, so its id is a stable key and its name and city are the latest ones
      c = { key: o.id, name: o.customerName.trim(), city: o.city, state: o.state, wholesale: false, returning: earlierCustomers.has(email), orders: 0, spend: 0, unpaid: 0, lastAt: o.createdAt.toISOString(), activity: Array.from({ length: buckets }, () => 0), recent: [] };
      map.set(email, c);
    }
    c.orders += 1;
    c.spend += o.total;
    if (o.paymentStatus !== "paid") c.unpaid += o.total;
    if (o.businessAccountId) c.wholesale = true;
    c.activity[Math.min(buckets - 1, Math.floor((o.createdAt.getTime() - start.getTime()) / span))] += o.total;
    if (c.recent.length < 4) c.recent.push({ id: o.id, number: o.number, status: o.status, total: o.total, at: o.createdAt.toISOString() });
  }
  return [...map.values()].sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name)).slice(0, limit);
}

/** Groups days into blocks of `size`, counted back from the last day so the newest block is always complete. */
export function groupDaily(daily: DayPoint[], size: number): DayPoint[] {
  const out: DayPoint[] = [];
  for (let to = daily.length; to > 0; to -= size) {
    const block = daily.slice(Math.max(0, to - size), to);
    out.unshift({ day: block[0].day, sales: block.reduce((s, d) => s + d.sales, 0), orders: block.reduce((s, d) => s + d.orders, 0) });
  }
  return out;
}

// Deterministic display helpers. The dashboard is a client component rendered on the server too, and Intl's compact
// notation and time formats differ between Node and browsers, which breaks hydration; these produce identical text.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Paise as short Indian rupees: ₹950, ₹9.4K, ₹1.8L, ₹2.1Cr. */
export function compactRupees(paise: number): string {
  const r = Math.round(paise / 100);
  const sign = r < 0 ? "-" : "";
  const a = Math.abs(r);
  const short = (n: number, unit: string) => `${sign}₹${(Math.round(n * 10) / 10).toString()}${unit}`;
  if (a >= 1_00_00_000) return short(a / 1_00_00_000, "Cr");
  if (a >= 1_00_000) return short(a / 1_00_000, "L");
  if (a >= 1_000) return short(a / 1_000, "K");
  return `${sign}₹${a}`;
}

/** "2026-12-05" -> "5 Dec" */
export function shortDay(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** ISO instant -> "09:05" in IST (24-hour). */
export function istTime(iso: string): string {
  const t = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  return `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

/** ISO instant -> "5 Dec, 09:05" in IST. */
export function istDateTime(iso: string): string {
  return `${shortDay(istDay(new Date(iso)))}, ${istTime(iso)}`;
}
