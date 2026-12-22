import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { createProduct } from "@/lib/content/products";
import { refreshStorefront } from "@/lib/content/refresh";
import { productCreateSchema } from "@/lib/content/schemas";
import { withRequestLog } from "@/lib/request-log";

/** Adds a product with its first pack sizes (ADR 0026). It is on sale as soon as this returns. */
export const POST = withRequestLog(async function POST(req: Request) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const parsed = await parseBody(req, productCreateSchema);
  if ("response" in parsed) return parsed.response;
  const r = await createProduct(parsed.data, auth.admin);
  if (!r.ok) {
    await writeAudit({ action: "product.create", outcome: "rejected", admin: auth.admin, details: { code: r.code } });
    return fail(r.message, r.status, r.fields);
  }
  refreshStorefront();
  return json({ ok: true, ...r.value }, 201);
});
