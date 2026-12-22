import { fail, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { addImage, addLocalVideo, listMedia } from "@/lib/media/assets";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from "@/lib/media/rules";
import { mediaMode } from "@/lib/media/storage";
import { withRequestLog } from "@/lib/request-log";

export const dynamic = "force-dynamic";

export const GET = withRequestLog(async function GET(req: Request) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  return json({ mode: mediaMode(), media: await listMedia() });
});

/** Uploads one photo (multipart field `file`). Videos are accepted here only by the dev/test disk store. */
export const POST = withRequestLog(async function POST(req: Request) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  // refuse an oversized body before reading it into memory (64 KB allowance for the multipart envelope)
  const limit = (mediaMode() === "local" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES) + 65_536;
  if (Number(req.headers.get("content-length") ?? 0) > limit) return fail("This file is too large.", 413);
  const file = await req.formData().then((f) => f.get("file")).catch(() => null);
  if (!(file instanceof File)) return fail("Choose a file to upload.", 400);
  const r = file.type.startsWith("video/") ? await addLocalVideo(file, auth.admin.actorId) : await addImage(file, auth.admin.actorId);
  await writeAudit({ action: "media.create", outcome: r.ok ? "success" : "rejected", admin: auth.admin, targetType: "media", targetId: r.ok ? r.value.id : undefined, details: r.ok ? { kind: r.value.kind, sizeBytes: r.value.sizeBytes } : { code: r.code } });
  return r.ok ? json({ ok: true, media: r.value }, 201) : fail(r.message, r.status);
});
