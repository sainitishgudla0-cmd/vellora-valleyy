import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { addVariant } from "@/lib/content/products";
import { refreshStorefront } from "@/lib/content/refresh";
import { variantCreateSchema } from "@/lib/content/schemas";
import { withRequestLog } from "@/lib/request-log";

export const POST = withRequestLog(async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const parsed = await parseBody(req, variantCreateSchema);
  if ("response" in parsed) return parsed.response;
  const r = await addVariant(id, parsed.data, auth.admin);
  if (!r.ok) {
    await writeAudit({ action: "variant.create", outcome: "rejected", admin: auth.admin, targetType: "product", targetId: id, details: { code: r.code } });
    return fail(r.message, r.status, r.fields);
  }
  refreshStorefront();
  return json({ ok: true, ...r.value }, 201);
});
