import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { del, get, issueSignedToken, put } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { resolveAppEnv } from "@/lib/env/app-env";
import { blobStoreHost } from "../../../config/media-host.mjs";
import { MAX_VIDEO_BYTES, VIDEO_TYPES, mediaPathname } from "./rules";

/**
 * Where uploaded files live (ADR 0026).
 *  - blob: a Vercel Blob store is connected (BLOB_STORE_ID with OIDC, or BLOB_READ_WRITE_TOKEN).
 *  - local: development/test without a store; files go to MEDIA_LOCAL_DIR (default .media) and are served by /api/media.
 *  - off: anywhere else. Uploads answer 503; nothing else is affected.
 */
export type MediaMode = "blob" | "local" | "off";

export function mediaMode(): MediaMode {
  if (blobStoreHost()) return "blob";
  try {
    const env = resolveAppEnv();
    return env === "development" || env === "test" ? "local" : "off";
  } catch {
    return "off";
  }
}

const localDir = () => path.resolve(/* turbopackIgnore: true */ process.env.MEDIA_LOCAL_DIR || ".media");
export const LOCAL_NAME = /^[a-z0-9-]{8,64}\.(webp|mp4|webm)$/;
const YEAR_S = 31_536_000;

export async function storeFile(id: string, ext: string, body: Buffer, contentType: string): Promise<string> {
  if (mediaMode() === "blob") {
    const r = await put(mediaPathname(id, ext), body, { access: "public", contentType, addRandomSuffix: false, cacheControlMaxAge: YEAR_S });
    return r.url;
  }
  await fs.mkdir(localDir(), { recursive: true });
  await fs.writeFile(path.join(localDir(), `${id}.${ext}`), body);
  return `/api/media/${id}.${ext}`;
}

export async function removeFile(url: string): Promise<void> {
  if (url.startsWith("/api/media/")) {
    const name = path.basename(url);
    if (LOCAL_NAME.test(name)) await fs.rm(path.join(localDir(), name), { force: true });
    return;
  }
  await del(url);
}

export async function readLocalFile(name: string): Promise<Buffer | null> {
  if (mediaMode() !== "local" || !LOCAL_NAME.test(name)) return null;
  return fs.readFile(path.join(localDir(), name)).catch(() => null);
}

/** Answers the browser SDK's request for a one-file, short-lived upload URL. The path is checked by the caller. */
export function issueVideoUpload(req: Request, body: HandleUploadPresignedBody) {
  return handleUploadPresigned({
    request: req,
    body,
    // Required by the SDK even though we register no completion callback (the admin confirms the upload itself).
    webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || "no-completion-callback",
    getSignedToken: async (pathname) => {
      const limits = { allowedContentTypes: Object.keys(VIDEO_TYPES), maximumSizeInBytes: MAX_VIDEO_BYTES, validUntil: Date.now() + 30 * 60_000 };
      return {
        token: await issueSignedToken({ pathname, operations: ["put"], ...limits }),
        urlOptions: { ...limits, addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: YEAR_S },
      };
    },
  });
}

/** Type, size and first bytes of an uploaded blob; null when it is not in our store. */
export async function inspectBlob(url: string): Promise<{ contentType: string; size: number; head: Uint8Array } | null> {
  const r = await get(url, { access: "public" });
  if (!r || r.statusCode !== 200) return null;
  const reader = r.stream.getReader();
  let head = new Uint8Array(0);
  while (head.length < 12) {
    const { done, value } = await reader.read();
    if (done) break;
    head = Uint8Array.from([...head, ...value.slice(0, 12)]);
  }
  await reader.cancel().catch(() => {});
  return { contentType: r.blob.contentType, size: r.blob.size, head };
}
