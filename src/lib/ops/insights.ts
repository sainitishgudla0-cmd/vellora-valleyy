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
export interface InsightSummary {
  range: InsightRange;
  from: string;
  to: string;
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
  daily: DayPoint[];
  byStatus: Share[];
  byState: Share[];
  byChannel: Share[];
  byPayment: Share[];
  topProducts: { name: string; quantity: number; sales: number }[];
  /** orders per IST hour of day (24 values) in the period */
  hourly: number[];
}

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

/**
 * @param rows orders created in [previousStart, end) (test orders already excluded)
 * @param earlierCustomers e-mails (lower-case) that ordered before `start`
 */
export function summarizeInsights(rows: InsightOrderRow[], earlierCustomers: ReadonlySet<string>, now: Date, range: InsightRange): InsightSummary {
  const { start, end } = periodBounds(now, range);
  const current = rows.filter((o) => o.createdAt >= start && o.createdAt < end);
  const previous = rows.filter((o) => o.createdAt < start);
  const sales = current.filter(countsAsSale);
  const previousSales = previous.filter(countsAsSale);

  const sum = (list: InsightOrderRow[]) => list.reduce((s, o) => s + o.total, 0);
  const gross = sum(sales);
  const previousGross = sum(previousSales);
  const avg = sales.length ? Math.round(gross / sales.length) : 0;
  const previousAvg = previousSales.length ? Math.round(previousGross / previousSales.length) : 0;
  const collected = sum(sales.filter((o) => o.paymentStatus === "paid"));

  const daily = new Map<string, DayPoint>();
  for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) {
    const day = istDay(new Date(t));
    daily.set(day, { day, sales: 0, orders: 0 });
  }
  const byStatus = new Map<string, number>(STATUS_ORDER.map((s) => [s, 0]));
  const byState = new Map<string, number>();
  const byChannel = new Map<string, number>([["Retail", 0], ["Wholesale", 0]]);
  const byPayment = new Map<string, number>([["Online", 0], ["Pay on delivery", 0]]);
  const products = new Map<string, { name: string; quantity: number; sales: number }>();
  const hourly = Array.from({ length: 24 }, () => 0);
  const customers = new Set<string>();

  for (const o of current) {
    byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);
    hourly[istHour(o.createdAt)] += 1;
  }
  for (const o of sales) {
    const point = daily.get(istDay(o.createdAt));
    if (point) {
      point.sales += o.total;
      point.orders += 1;
    }
    const state = o.state.trim() || "Unknown";
    byState.set(state, (byState.get(state) ?? 0) + o.total);
    const channel = o.businessAccountId ? "Wholesale" : "Retail";
    byChannel.set(channel, (byChannel.get(channel) ?? 0) + o.total);
    const pay = o.paymentMethod === "cod" ? "Pay on delivery" : "Online";
    byPayment.set(pay, (byPayment.get(pay) ?? 0) + o.total);
    customers.add(o.email.trim().toLowerCase());
    for (const it of o.items) {
      const p = products.get(it.productName) ?? { name: it.productName, quantity: 0, sales: 0 };
      p.quantity += it.quantity;
      p.sales += it.lineTotal;
      products.set(it.productName, p);
    }
  }
  const returning = [...customers].filter((e) => earlierCustomers.has(e)).length;

  return {
    range,
    from: istDay(start),
    to: istDay(new Date(end.getTime() - 1)),
    kpis: {
      grossSales: kpi(gross, previousGross),
      orders: kpi(sales.length, previousSales.length),
      averageOrder: kpi(avg, previousAvg),
      collectedShare: gross ? collected / gross : 0,
      returningShare: customers.size ? returning / customers.size : 0,
      customers: customers.size,
    },
    daily: [...daily.values()],
    byStatus: STATUS_ORDER.map((label) => ({ label, value: byStatus.get(label) ?? 0 })),
    byState: topShares(byState, 4),
    byChannel: [...byChannel.entries()].map(([label, value]) => ({ label, value })),
    byPayment: [...byPayment.entries()].map(([label, value]) => ({ label, value })),
    topProducts: [...products.values()].sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name)).slice(0, 5),
    hourly,
  };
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
