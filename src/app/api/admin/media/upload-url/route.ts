import { z } from "zod";
import { fail, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/auth/audit";
import { errorName, log } from "@/lib/log";
import { isAllowedMediaUrl } from "@/lib/media/rules";
import { issueVideoUpload, mediaMode } from "@/lib/media/storage";
import { withRequestLog } from "@/lib/request-log";

const schema = z.object({
  type: z.literal("blob.generate-presigned-url"),
  payload: z.object({ pathname: z.string().max(120).refine((p) => p.startsWith("media/") && isAllowedMediaUrl(`/api/${p}`, "video"), "Unexpected file name"), clientPayload: z.null(), multipart: z.boolean() }),
});

/**
 * Lets the signed-in browser put ONE video into the store (Vercel Functions cannot receive bodies above 4.5 MB). The
 * request shape is the Blob SDK's; the URL is limited to that path, the video types, the size cap and 30 minutes.
 */
export const POST = withRequestLog(async function POST(req: Request) {
  const auth = await requireAdmin(req, "catalog:write");
  if ("response" in auth) return auth.response;
  const parsed = await parseBody(req, schema);
  if ("response" in parsed) return parsed.response;
  if (mediaMode() !== "blob") return fail("Uploads are not set up yet: connect a Vercel Blob store to this project.", 503);
  try {
    const issued = await issueVideoUpload(req, parsed.data);
    await writeAudit({ action: "media.upload_url", outcome: "success", admin: auth.admin, targetType: "media" });
    return json(issued);
  } catch (e) {
    log.error("media.upload_url_failed", { error: errorName(e) });
    await writeAudit({ action: "media.upload_url", outcome: "failed", admin: auth.admin, targetType: "media" });
    return fail("The upload could not be started. Please try again.", 503);
  }
});
