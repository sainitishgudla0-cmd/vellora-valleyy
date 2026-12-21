import "server-only";
import crypto from "node:crypto";
import sharp, { type OutputInfo } from "sharp";
import type { MediaAsset } from "@prisma/client";
import { db } from "@/lib/db";
import { errorName, log } from "@/lib/log";
import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE, MAX_VIDEO_BYTES, VIDEO_TYPES, isAllowedMediaUrl, looksLikeVideo } from "./rules";
import { inspectBlob, mediaMode, removeFile, storeFile } from "./storage";

type Result<T> = { ok: true; value: T } | { ok: false; status: number; code: string; message: string };
const no = (status: number, code: string, message: string) => ({ ok: false as const, status, code, message });

export const mediaView = (a: MediaAsset) => ({ id: a.id, kind: a.kind as "image" | "video", url: a.url, name: a.name, sizeBytes: a.sizeBytes, width: a.width, height: a.height, createdAt: a.createdAt.toISOString() });
export type MediaView = ReturnType<typeof mediaView>;

export const listMedia = async (take = 200) => (await db.mediaAsset.findMany({ orderBy: { createdAt: "desc" }, take })).map(mediaView);

const cleanName = (n: string) => n.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 120) || "upload";
const OFF = no(503, "storage_off", "Uploads are not set up yet: connect a Vercel Blob store to this project.");

/**
 * Every photo is decoded and re-encoded: this proves it is an image, drops camera metadata (GPS position included),
 * applies the camera's rotation and caps the dimensions. SVG and anything else sharp could render is refused.
 */
export async function addImage(file: File, createdBy: string): Promise<Result<MediaView>> {
  if (mediaMode() === "off") return OFF;
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return no(413, "too_large", "Photos can be up to 4 MB.");
  let out: { data: Buffer; info: OutputInfo };
  try {
    const src = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 });
    const { format } = await src.metadata();
    if (!format || !["jpeg", "png", "webp", "heif"].includes(format)) return no(422, "bad_type", "Use a JPG, PNG or WebP photo.");
    out = await src.rotate().resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  } catch {
    return no(422, "unreadable", "This file could not be read as a photo.");
  }
  return save("image", file.name, "webp", "image/webp", out.data, createdBy, out.info);
}

/** Dev/test only: with a Blob store, videos are uploaded by the browser and confirmed through `confirmVideo`. */
export async function addLocalVideo(file: File, createdBy: string): Promise<Result<MediaView>> {
  if (mediaMode() !== "local") return no(422, "bad_type", "Use a JPG, PNG or WebP photo.");
  if (file.size === 0 || file.size > MAX_VIDEO_BYTES) return no(413, "too_large", "Videos can be up to 60 MB.");
  const body = Buffer.from(await file.arrayBuffer());
  if (!VIDEO_TYPES[file.type] || !looksLikeVideo(body.subarray(0, 12), file.type)) return no(422, "bad_type", "Use an MP4 or WebM video.");
  return save("video", file.name, VIDEO_TYPES[file.type], file.type, body, createdBy);
}

async function save(kind: "image" | "video", name: string, ext: string, contentType: string, body: Buffer, createdBy: string, size?: { width: number; height: number }): Promise<Result<MediaView>> {
  let url: string;
  try {
    url = await storeFile(crypto.randomUUID(), ext, body, contentType);
  } catch (e) {
    log.error("media.store_failed", { kind, error: errorName(e) });
    return no(503, "storage_failed", "The file could not be stored. Please try again.");
  }
  return { ok: true, value: mediaView(await db.mediaAsset.create({ data: { kind, url, name: cleanName(name), contentType, sizeBytes: body.length, width: size?.width, height: size?.height, createdBy } })) };
}

/** Records a video the browser has just put in the store, after checking the stored file itself. */
export async function confirmVideo(url: string, name: string, createdBy: string): Promise<Result<MediaView>> {
  if (mediaMode() !== "blob") return OFF;
  if (!url.startsWith("https://") || !isAllowedMediaUrl(url, "video")) return no(422, "bad_url", "This video is not in the shop's storage.");
  const existing = await db.mediaAsset.findUnique({ where: { url } });
  if (existing) return { ok: true, value: mediaView(existing) };
  let found: Awaited<ReturnType<typeof inspectBlob>>;
  try {
    found = await inspectBlob(url);
  } catch (e) {
    log.error("media.inspect_failed", { error: errorName(e) });
    return no(503, "storage_failed", "The upload could not be checked. Please try again.");
  }
  if (!found) return no(404, "not_found", "The uploaded video was not found.");
  if (found.size === 0 || found.size > MAX_VIDEO_BYTES || !VIDEO_TYPES[found.contentType] || !looksLikeVideo(found.head, found.contentType)) {
    await removeFile(url).catch((e) => log.error("media.remove_failed", { error: errorName(e) }));
    return no(422, "bad_type", "Use an MP4 or WebM video up to 60 MB.");
  }
  const row = await db.mediaAsset.upsert({ where: { url }, update: {}, create: { kind: "video", url, name: cleanName(name), contentType: found.contentType, sizeBytes: found.size, createdBy } });
  return { ok: true, value: mediaView(row) };
}

/** Deletes an unused file. Anything still shown by a product, a pack or the homepage is refused with its name. */
export async function deleteMedia(id: string): Promise<Result<null>> {
  const asset = await db.mediaAsset.findUnique({ where: { id } });
  if (!asset) return no(404, "not_found", "File not found");
  const [product, variant, content] = await Promise.all([
    db.product.findFirst({ where: { images: { contains: asset.url } }, select: { name: true } }),
    db.variant.findFirst({ where: { image: asset.url }, select: { product: { select: { name: true } } } }),
    db.siteContent.findFirst({ where: { value: { contains: asset.url } }, select: { key: true } }),
  ]);
  const user = product?.name ?? variant?.product.name ?? (content ? "the homepage" : null);
  if (user) return no(409, "in_use", `This file is used by ${user}. Replace it there first.`);
  await db.mediaAsset.delete({ where: { id } });
  // the row is gone, so nobody can pick the file any more; a failed file delete only leaves an unlinked file behind
  await removeFile(asset.url).catch((e) => log.error("media.remove_failed", { id, error: errorName(e) }));
  return { ok: true, value: null };
}
