import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { updateProduct } from "@/lib/content/products";
import { refreshStorefront } from "@/lib/content/refresh";
import { productPatchSchema } from "@/lib/content/schemas";
import { withRequestLog } from "@/lib/request-log";

type Ctx = { params: Promise<{ id: string }> };

/** Edits details, photos and visibility. `active: true` brings back a deleted product. */
export const PATCH = withRequestLog(async function PATCH(req: Request, { params }: Ctx) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const parsed = await parseBody(req, productPatchSchema);
  if ("response" in parsed) return parsed.response;
  const r = await updateProduct(id, parsed.data);
  await writeAudit({ action: "product.update", outcome: r.ok ? "success" : "rejected", admin: auth.admin, targetType: "product", targetId: id, details: { fields: Object.keys(parsed.data), ...(parsed.data.active !== undefined && { active: parsed.data.active }), ...(!r.ok && { code: r.code }) } });
  if (!r.ok) return fail(r.message, r.status, r.fields);
  refreshStorefront();
  return json({ ok: true, ...r.value });
});

/** Takes a product off the shop. The row stays, because past orders and invoices refer to it. */
export const DELETE = withRequestLog(async function DELETE(req: Request, { params }: Ctx) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const r = await updateProduct(id, { active: false });
  await writeAudit({ action: "product.delete", outcome: r.ok ? "success" : "rejected", admin: auth.admin, targetType: "product", targetId: id });
  if (!r.ok) return fail(r.message, r.status);
  refreshStorefront();
  return json({ ok: true, ...r.value });
});
