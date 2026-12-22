import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit, writeAuditTx } from "@/lib/auth/audit";
import { shippingRuleSchema } from "@/lib/fulfilment/schemas";
import { withRequestLog } from "@/lib/request-log";

export const dynamic = "force-dynamic";

export const GET = withRequestLog(async function GET(req: Request) {
  const auth = await requireAdmin(req, "fulfilment:read");
  if ("response" in auth) return auth.response;
  const rules = await db.shippingRule.findMany({ orderBy: { pincodePrefix: "asc" } });
  return json({ rules, legacyMode: rules.filter((r) => r.active).length === 0 });
});

/** With no active rule every pincode is served at the site's default fee; with any active rule an order's pincode needs a matching one (longest prefix wins; empty prefix = catch-all). Amounts are paise. */
export const POST = withRequestLog(async function POST(req: Request) {
  const auth = await requireAdmin(req, "fulfilment:write");
  if ("response" in auth) return auth.response;
  const parsed = await parseBody(req, shippingRuleSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const r = await db.$transaction(async (tx) => {
      const rule = await tx.shippingRule.create({ data: { ...parsed.data, freeAboveSubtotal: parsed.data.freeAboveSubtotal ?? null } });
      await writeAuditTx(tx, { action: "shipping_rule.create", outcome: "success", admin: auth.admin, targetType: "shipping_rule", targetId: rule.id, details: { pincodePrefix: rule.pincodePrefix, serviceable: rule.serviceable, fee: rule.fee, freeAboveSubtotal: rule.freeAboveSubtotal, active: rule.active } });
      return rule;
    });
    return json({ rule: r }, 201);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      await writeAudit({ action: "shipping_rule.create", outcome: "rejected", admin: auth.admin, details: { code: "prefix_in_use" } });
      return Response.json({ error: "A rule for this pincode prefix already exists", code: "prefix_in_use" }, { status: 409 });
    }
    throw e;
  }
});
