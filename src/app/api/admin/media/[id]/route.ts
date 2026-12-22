import { fail, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { deleteMedia } from "@/lib/media/assets";
import { withRequestLog } from "@/lib/request-log";

export const DELETE = withRequestLog(async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const r = await deleteMedia(id);
  await writeAudit({ action: "media.delete", outcome: r.ok ? "success" : "rejected", admin: auth.admin, targetType: "media", targetId: id, details: r.ok ? undefined : { code: r.code } });
  return r.ok ? json({ ok: true }) : fail(r.message, r.status);
});
