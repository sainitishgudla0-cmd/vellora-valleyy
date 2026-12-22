import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { removeVariant, updateVariantDetails } from "@/lib/content/products";
import { refreshStorefront } from "@/lib/content/refresh";
import { variantPatchSchema } from "@/lib/content/schemas";
import { withRequestLog } from "@/lib/request-log";

type Ctx = { params: Promise<{ id: string }> };

/** What is printed on a pack: size, barcode, MRP, shelf life, HS code, photo, and its selling price. Stock has its own route. */
export const PATCH = withRequestLog(async function PATCH(req: Request, { params }: Ctx) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const parsed = await parseBody(req, variantPatchSchema);
  if ("response" in parsed) return parsed.response;
  const r = await updateVariantDetails(id, parsed.data, auth.admin);
  if (!r.ok) {
    await writeAudit({ action: "variant.details", outcome: "rejected", admin: auth.admin, targetType: "variant", targetId: id, details: { code: r.code } });
    return fail(r.message, r.status, r.fields);
  }
  refreshStorefront();
  return json({ ok: true, ...r.value });
});

export const DELETE = withRequestLog(async function DELETE(req: Request, { params }: Ctx) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const r = await removeVariant(id, auth.admin);
  if (!r.ok) {
    await writeAudit({ action: "variant.delete", outcome: "rejected", admin: auth.admin, targetType: "variant", targetId: id, details: { code: r.code } });
    return fail(r.message, r.status);
  }
  refreshStorefront();
  return json({ ok: true });
});
