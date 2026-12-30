import { describe, expect, it } from "vitest";
import { buildTimeline, compactRupees, groupDaily, summarizeCustomers, countsAsSale, istDateTime, istTime, shortDay, istDay, istDayStart, istHour, parseRange, periodBounds, summarizeInsights, type InsightOrderRow } from "@/lib/ops/insights";
import { curveY, smoothPath } from "@/components/admin/insights/curve";

// 2026-12-19 12:00 IST
const NOW = new Date("2026-12-19T06:30:00Z");
let seq = 0;
function order(at: string, over: Partial<InsightOrderRow> = {}): InsightOrderRow {
  seq += 1;
  return {
    id: `o${seq}`,
    number: `VV-${seq}`,
    createdAt: new Date(at),
    status: "paid",
    paymentStatus: "paid",
    paymentMethod: "razorpay",
    paymentMode: "razorpay",
    customerName: "Test Person",
    email: `buyer${seq}@example.test`,
    city: "Hyderabad",
    state: "Telangana",
    total: 100_000,
    businessAccountId: null,
    items: [{ productName: "Almonds", quantity: 1, lineTotal: 100_000 }],
    ...over,
  };
}

describe("IST bucketing", () => {
  it("puts 19:00 UTC into the next IST day and hour 00", () => {
    const d = new Date("2026-12-18T19:00:00Z"); // 00:30 IST on the 19th
    expect(istDay(d)).toBe("2026-12-19");
    expect(istHour(d)).toBe(0);
    expect(istDayStart(d).toISOString()).toBe("2026-12-18T18:30:00.000Z");
  });

  it("periods are whole IST days ending tonight", () => {
    const { previousStart, start, end } = periodBounds(NOW, 7);
    expect(end.toISOString()).toBe("2026-12-19T18:30:00.000Z");
    expect(start.toISOString()).toBe("2026-12-12T18:30:00.000Z");
    expect(previousStart.toISOString()).toBe("2026-12-05T18:30:00.000Z");
  });

  it("parseRange accepts only 7/30/90 and defaults to 30", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("365")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
    expect(parseRange("abc")).toBe(30);
  });
});

describe("summarizeInsights", () => {
  it("excludes cancelled and mock-paid orders from sales but counts them in the pipeline", () => {
    expect(countsAsSale({ status: "cancelled", paymentMode: "razorpay" })).toBe(false);
    expect(countsAsSale({ status: "paid", paymentMode: "mock" })).toBe(false);
    expect(countsAsSale({ status: "pending_confirmation", paymentMode: null })).toBe(true);
    const rows = [
      order("2026-12-18T05:00:00Z"),
      order("2026-12-18T06:00:00Z", { status: "cancelled", total: 999_999 }),
      order("2026-12-18T07:00:00Z", { paymentMode: "mock", total: 888_888 }),
    ];
    const r = summarizeInsights(rows, new Set(), NOW, 7);
    expect(r.kpis.grossSales.value).toBe(100_000);
    expect(r.kpis.orders.value).toBe(1);
    expect(r.byStatus.find((x) => x.label === "cancelled")?.value).toBe(1);
    expect(r.byStatus.find((x) => x.label === "paid")?.value).toBe(2);
  });

  it("compares with the previous period and reports null change when it was empty", () => {
    const rows = [order("2026-12-18T05:00:00Z", { total: 300_000 }), order("2026-12-10T05:00:00Z", { total: 200_000 })];
    const r = summarizeInsights(rows, new Set(), NOW, 7);
    expect(r.kpis.grossSales).toEqual({ value: 300_000, previous: 200_000, change: 0.5 });
    const empty = summarizeInsights([order("2026-12-18T05:00:00Z")], new Set(), NOW, 7);
    expect(empty.kpis.grossSales.change).toBeNull();
  });

  it("fills one point per day, including days without orders", () => {
    const r = summarizeInsights([order("2026-12-19T01:00:00Z", { total: 50_000 })], new Set(), NOW, 7);
    expect(r.daily).toHaveLength(7);
    expect(r.daily[0].day).toBe("2026-12-13");
    expect(r.daily.at(-1)).toEqual({ day: "2026-12-19", sales: 50_000, orders: 1 });
    expect(r.from).toBe("2026-12-13");
    expect(r.to).toBe("2026-12-19");
  });

  it("splits collected, channel, payment and returning customers", () => {
    const rows = [
      order("2026-12-18T05:00:00Z", { email: "Repeat@Example.test", total: 100_000 }),
      order("2026-12-18T06:00:00Z", { paymentStatus: "unpaid", paymentMethod: "cod", total: 300_000, businessAccountId: "b1" }),
    ];
    const r = summarizeInsights(rows, new Set(["repeat@example.test"]), NOW, 7);
    expect(r.kpis.collectedShare).toBeCloseTo(0.25);
    expect(r.kpis.returningShare).toBeCloseTo(0.5);
    expect(r.kpis.customers).toBe(2);
    expect(r.byChannel).toEqual([
      { label: "Retail", value: 100_000 },
      { label: "Wholesale", value: 300_000 },
    ]);
    expect(r.byPayment).toEqual([
      { label: "Online", value: 100_000 },
      { label: "Pay on delivery", value: 300_000 },
    ]);
    expect(r.kpis.averageOrder.value).toBe(200_000);
  });

  it("groups states beyond the top four into Other and ranks products by sales", () => {
    const states = ["A", "B", "C", "D", "E", "F"];
    const rows = states.map((st, i) =>
      order("2026-12-18T05:00:00Z", { state: st, total: (i + 1) * 10_000, items: [{ productName: `P${i}`, quantity: i + 1, lineTotal: (i + 1) * 10_000 }] }),
    );
    const r = summarizeInsights(rows, new Set(), NOW, 7);
    expect(r.byState.map((x) => x.label)).toEqual(["F", "E", "D", "C", "Other"]);
    expect(r.byState.at(-1)?.value).toBe(30_000);
    expect(r.topProducts.map((p) => p.name)).toEqual(["P5", "P4", "P3", "P2", "P1"]);
  });

  it("counts orders per IST hour", () => {
    const r = summarizeInsights([order("2026-12-18T04:45:00Z"), order("2026-12-18T04:50:00Z")], new Set(), NOW, 7); // 10:15/10:20 IST
    expect(r.hourly[10]).toBe(2);
    expect(r.hourly.reduce((a, b) => a + b, 0)).toBe(2);
  });
});

describe("display helpers (identical on server and client)", () => {
  it("compactRupees uses Indian units", () => {
    expect(compactRupees(0)).toBe("₹0");
    expect(compactRupees(95_000)).toBe("₹950");
    expect(compactRupees(940_000)).toBe("₹9.4K");
    expect(compactRupees(18_000_000)).toBe("₹1.8L");
    expect(compactRupees(2_100_000_000)).toBe("₹2.1Cr");
  });
  it("formats days and IST times", () => {
    expect(shortDay("2026-12-05")).toBe("5 Dec");
    expect(istTime("2026-12-18T19:00:00Z")).toBe("00:30");
    expect(istDateTime("2026-12-18T19:00:00Z")).toBe("19 Dec, 00:30");
  });
});

describe("buildTimeline", () => {
  const rows = [
    order("2026-12-06T05:00:00Z", { total: 40_000 }), // previous period, day 1
    order("2026-12-12T05:00:00Z", { total: 60_000 }), // previous period, day 7
    order("2026-12-13T05:00:00Z", { email: "a@example.test", total: 100_000 }), // day 1
    order("2026-12-15T05:00:00Z", { email: "a@example.test", total: 50_000, paymentStatus: "unpaid" }), // day 3
    order("2026-12-15T06:00:00Z", { status: "cancelled", total: 999_999 }),
    order("2026-12-19T05:00:00Z", { email: "b@example.test", total: 30_000, state: "Kerala" }), // day 7
  ];
  const earlier = new Set(["b@example.test"]);
  // the loader reads newest first
  const frames = buildTimeline([...rows].reverse(), earlier, NOW, 7);

  it("has one frame per day and its last frame equals the summary", () => {
    const summary = summarizeInsights(rows, earlier, NOW, 7);
    expect(frames.map((f) => f.day)).toEqual(summary.daily.map((d) => d.day));
    const { day: _day, recent: _recent, ...last } = frames[6];
    const { range: _range, from: _from, to: _to, daily: _daily, ...totals } = summary;
    expect(last).toEqual(totals);
  });

  it("counts only orders placed up to that day, against as many days of the previous period", () => {
    expect(frames[0].kpis.grossSales).toMatchObject({ value: 100_000, previous: 40_000 });
    expect(frames[1].kpis.orders.value).toBe(1);
    expect(frames[2].kpis.grossSales.value).toBe(150_000);
    expect(frames[2].kpis.collectedShare).toBeCloseTo(100 / 150);
    expect(frames[5].kpis.returningShare).toBe(0);
    expect(frames[6].kpis).toMatchObject({ returningShare: 0.5, grossSales: { value: 180_000, previous: 100_000 } });
  });

  it("does not let a later day change an earlier frame", () => {
    expect(frames[0].topProducts).toEqual([{ name: "Almonds", quantity: 1, sales: 100_000 }]);
    expect(frames[0].hourly.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it("lists the newest orders first, first names only", () => {
    expect(frames[2].recent.map((r) => r.id)).toEqual([rows[4].id, rows[3].id, rows[2].id]);
    expect(frames[2].recent[0].name).toBe("Test");
  });
});

describe("summarizeCustomers", () => {
  it("groups by e-mail without returning it, richest first, sales only", () => {
    const rows = [
      order("2026-12-14T05:00:00Z", { email: "A@example.test", customerName: "Asha", city: "Old", total: 100 }),
      order("2026-12-18T05:00:00Z", { email: "a@example.test", customerName: "Asha", city: "New", total: 300, paymentStatus: "unpaid" }),
      order("2026-12-18T06:00:00Z", { email: "a@example.test", status: "cancelled", total: 9_999 }),
      order("2026-12-18T05:00:00Z", { email: "b@example.test", customerName: "Bala", total: 900, businessAccountId: "biz" }),
      order("2026-12-01T05:00:00Z", { email: "c@example.test", total: 5_000 }),
    ];
    const list = summarizeCustomers(rows, new Set(["a@example.test"]), NOW, 7);
    expect(list.map((c) => c.name)).toEqual(["Bala", "Asha"]);
    expect(list[0]).toMatchObject({ wholesale: true, returning: false });
    expect(list[1]).toMatchObject({ city: "New", orders: 2, spend: 400, unpaid: 300, returning: true, activity: [0, 100, 0, 0, 0, 300, 0] });
    expect(JSON.stringify(list)).not.toContain("@example.test");
  });
});

describe("chart helpers", () => {
  it("groupDaily keeps the newest block complete and the total unchanged", () => {
    const days = Array.from({ length: 9 }, (_, i) => ({ day: `2026-12-0${i + 1}`, sales: 1, orders: 2 }));
    expect(groupDaily(days, 7)).toEqual([
      { day: "2026-12-01", sales: 2, orders: 4 },
      { day: "2026-12-03", sales: 7, orders: 14 },
    ]);
    expect(groupDaily(days, 1)).toEqual(days);
    expect(groupDaily([], 7)).toEqual([]);
  });

  it("curveY meets the points and stays on the drawn curve between them", () => {
    const pts: [number, number][] = [[0, 10], [10, 30], [20, 0]];
    expect(smoothPath(pts)).toBe("M0,10 C5,10 5,30 10,30 C15,30 15,0 20,0");
    expect([0, 1, 2].map((i) => curveY(pts, i))).toEqual([10, 30, 0]);
    expect(curveY(pts, 0.5)).toBeCloseTo(20, 3);
    expect(curveY(pts, 9)).toBe(0);
    expect(curveY([], 1)).toBe(0);
  });
});
