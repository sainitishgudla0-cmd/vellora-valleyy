import { z } from "zod";
import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { confirmVideo } from "@/lib/media/assets";
import { withRequestLog } from "@/lib/request-log";

const schema = z.strictObject({ url: z.string().max(300), name: z.string().max(200) });

/** Adds a video the browser has uploaded to the store; the stored file is checked before it is listed. */
export const POST = withRequestLog(async function POST(req: Request) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const parsed = await parseBody(req, schema);
  if ("response" in parsed) return parsed.response;
  const r = await confirmVideo(parsed.data.url, parsed.data.name, auth.admin.actorId);
  await writeAudit({ action: "media.create", outcome: r.ok ? "success" : "rejected", admin: auth.admin, targetType: "media", targetId: r.ok ? r.value.id : undefined, details: r.ok ? { kind: "video", sizeBytes: r.value.sizeBytes } : { code: r.code } });
  return r.ok ? json({ ok: true, media: r.value }, 201) : fail(r.message, r.status);
});
