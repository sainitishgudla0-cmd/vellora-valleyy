import { json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { saveHero } from "@/lib/content/hero";
import { refreshStorefront } from "@/lib/content/refresh";
import { heroSchema } from "@/lib/content/schemas";
import { withRequestLog } from "@/lib/request-log";

/** Replaces the homepage hero's words, links, photos and video. */
export const PUT = withRequestLog(async function PUT(req: Request) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const parsed = await parseBody(req, heroSchema);
  if ("response" in parsed) return parsed.response;
  await saveHero(parsed.data, auth.admin.actorId);
  await writeAudit({ action: "hero.update", outcome: "success", admin: auth.admin, targetType: "content", targetId: "hero" });
  refreshStorefront();
  return json({ ok: true });
});
