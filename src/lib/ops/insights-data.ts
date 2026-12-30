import "server-only";
import { db } from "@/lib/db";
import { TEST_ENQUIRY_WHERE, TEST_ORDER_WHERE } from "@/lib/test-data";
import { buildTimeline, firstName, periodBounds, summarizeCustomers, summarizeInsights, type CustomerRow, type InsightFrame, type InsightRange, type InsightSummary } from "./insights";

/** Hard cap on rows read for one dashboard view (two periods of at most 90 days). */
const MAX_ROWS = 20_000;

export interface ActivityItem {
  kind: "order" | "enquiry";
  id: string;
  title: string;
  detail: string;
  status: string;
  amount?: number;
  at: string;
}

export interface InsightsView {
  summary: InsightSummary;
  timeline: InsightFrame[];
  customers: CustomerRow[];
  activity: ActivityItem[];
  truncated: boolean;
}

/** Read-only: loads orders for the current and previous period (test data excluded) and the latest activity. */
export async function loadInsights(range: InsightRange, now = new Date()): Promise<InsightsView> {
  const { previousStart, end } = periodBounds(now, range);
  const notTest = { NOT: TEST_ORDER_WHERE };
  const [rows, recentOrders, recentEnquiries] = await Promise.all([
    db.order.findMany({
      where: { AND: [notTest, { createdAt: { gte: previousStart, lt: end } }] },
      orderBy: { createdAt: "desc" },
      take: MAX_ROWS,
      select: {
        id: true,
        number: true,
        createdAt: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        paymentMode: true,
        customerName: true,
        email: true,
        city: true,
        state: true,
        total: true,
        businessAccountId: true,
        items: { select: { productName: true, quantity: true, lineTotal: true } },
      },
    }),
    db.order.findMany({ where: notTest, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, number: true, customerName: true, city: true, status: true, total: true, createdAt: true } }),
    db.enquiry.findMany({ where: { NOT: TEST_ENQUIRY_WHERE }, orderBy: { createdAt: "desc" }, take: 4, select: { id: true, type: true, name: true, city: true, status: true, createdAt: true } }),
  ]);

  const { start } = periodBounds(now, range);
  const emails = [...new Set(rows.filter((o) => o.createdAt >= start).map((o) => o.email.trim().toLowerCase()))];
  const earlier = emails.length
    ? await db.order.findMany({
        where: { AND: [notTest, { createdAt: { lt: start } }, { email: { in: emails, mode: "insensitive" } }] },
        select: { email: true },
        distinct: ["email"],
      })
    : [];
  const earlierSet = new Set(earlier.map((o) => o.email.trim().toLowerCase()));

  const activity: ActivityItem[] = [
    ...recentOrders.map((o) => ({
      kind: "order" as const,
      id: o.id,
      title: `Order ${o.number}`,
      detail: [firstName(o.customerName), o.city].filter(Boolean).join(" · "),
      status: o.status,
      amount: o.total,
      at: o.createdAt.toISOString(),
    })),
    ...recentEnquiries.map((e) => ({
      kind: "enquiry" as const,
      id: e.id,
      title: e.type === "business" ? "Business enquiry" : "Contact enquiry",
      detail: [firstName(e.name), e.city].filter(Boolean).join(" · "),
      status: e.status,
      at: e.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  return {
    summary: summarizeInsights(rows, earlierSet, now, range),
    timeline: buildTimeline(rows, earlierSet, now, range),
    customers: summarizeCustomers(rows, earlierSet, now, range),
    activity,
    truncated: rows.length >= MAX_ROWS,
  };
}
