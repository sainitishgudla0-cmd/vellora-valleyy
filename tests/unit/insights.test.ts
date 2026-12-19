import { describe, expect, it } from "vitest";
import { compactRupees, countsAsSale, istDateTime, istTime, shortDay, istDay, istDayStart, istHour, parseRange, periodBounds, summarizeInsights, type InsightOrderRow } from "@/lib/ops/insights";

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
