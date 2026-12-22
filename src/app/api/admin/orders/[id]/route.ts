import { NextResponse } from "next/server";
import { z } from "zod";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { OFFLINE_METHODS, updateOrderAsAdmin } from "@/lib/orders/admin-update";
import { withRequestLog } from "@/lib/request-log";

const schema = z.object({
  // Derived from the Prisma enums so the API and the database cannot drift apart.
  status: z.enum(OrderStatus).optional(),
  paymentStatus: z.enum(PaymentStatus).optional(),
  // Free text recorded on the audit event. Required for payment edits (enforced by the state machine).
  reason: z.string().trim().max(500).optional(),
  // External payment reference for a manual payment confirmation (request-only orders).
  paymentReference: z.string().trim().max(80).optional(),
  // M11 P1-T2: required with any paymentStatus change: the full amount (paise) the recorder attests, and how it moved
  offline: z.strictObject({ amountPaise: z.number().int().positive().max(100_000_000), method: z.enum(OFFLINE_METHODS) }).optional(),
});

/** Contract: docs/API-CONTRACTS.md (Admin). Every change goes through the order state machine (ADR 0010). */
export const PATCH = withRequestLog(async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req, "orders:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const parsed = await parseBody(req, schema);
  if ("response" in parsed) return parsed.response;

  // ids and field names only: the free-text reason and payment reference live on the OrderEvent, not here
  const base = { action: "order.update", admin: auth.admin, targetType: "order", targetId: id } as const;
  // M11 P1-T2: recording money that moved outside any gateway is its own permission (owner only for now), never the
  // shared-password session; holding orders:write is not enough.
  if (parsed.data.paymentStatus !== undefined && !auth.admin.can("payments:record")) {
    await writeAudit({ action: "access.denied", outcome: "denied", admin: auth.admin, targetType: "order", targetId: id, details: { permission: "payments:record", method: req.method } });
    return fail("Recording offline payments needs an owner account", 403);
  }
  const r = await updateOrderAsAdmin({ orderId: id, ...parsed.data, adminId: auth.admin.actorId, audit: auth.admin });
  const changed = { status: parsed.data.status, paymentStatus: parsed.data.paymentStatus };
  if (r.ok) {
    // a real change was audited inside its transaction (P1-T4); a no-op is recorded here, best-effort
    if (!r.changed) await writeAudit({ ...base, outcome: "success", details: { ...changed, changed: false } });
    return json({ ok: true });
  }
  await writeAudit({ ...base, outcome: "rejected", details: { ...changed, code: r.code } });
  switch (r.code) {
    case "not_found":
      return fail("Order not found", 404);
    case "reason_required":
      return fail(r.message, 422, { reason: "A reason is required for this change" });
    case "offline_details_required":
    case "amount_mismatch":
      return fail(r.message, 422, { offline: r.message });
    case "reference_required":
    case "invalid_reason":
      return fail(r.message, 422, { [r.code === "reference_required" ? "paymentReference" : "reason"]: r.message });
    default:
      // invalid_transition, actor_not_allowed, stale_state, payment_edit_not_allowed, no_payment_record, reference_in_use
      return NextResponse.json({ error: r.message, code: r.code }, { status: 409 });
  }
});
