import { blobStoreHost } from "../../../config/media-host.mjs";

/**
 * What counts as usable media (ADR 0026). Pure apart from reading the store id. A stored URL is rendered by the shop and
 * fetched by the image optimiser, so only three sources are ever accepted: files shipped in /public/images, this
 * project's own Blob store, and the dev/test disk store.
 */
export type MediaKind = "image" | "video";

/** Below the 4.5 MB request limit of a Vercel Function; the admin shrinks larger photos before sending them. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Videos go straight from the browser to the store, so this is a page-weight limit, not a platform one. */
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
export const VIDEO_TYPES: Readonly<Record<string, string>> = { "video/mp4": "mp4", "video/webm": "webm" };
export const MAX_IMAGE_EDGE = 2400;

const EXT: Record<MediaKind, string> = { image: "(?:webp|png|jpe?g|avif)", video: "(?:mp4|webm)" };
const FILE = "[a-z0-9-]{8,64}";

export const mediaPathname = (id: string, ext: string) => `media/${id}.${ext}`;

export function isAllowedMediaUrl(url: string, kind: MediaKind, host: string | null = blobStoreHost()): boolean {
  if (url.length > 300 || url.includes("..")) return false;
  if (new RegExp(`^/images/[A-Za-z0-9/_.-]+\\.${EXT[kind]}$`).test(url)) return true;
  if (new RegExp(`^/api/media/${FILE}\\.${EXT[kind]}$`).test(url)) return true;
  return host !== null && url.startsWith(`https://${host}/`) && new RegExp(`^/media/${FILE}\\.${EXT[kind]}$`).test(url.slice(`https://${host}`.length));
}

/** A remote URL from a store this deployment is not connected to (e.g. copied data): the image optimiser would refuse it. */
export const isForeignMediaUrl = (url: unknown, host: string | null = blobStoreHost()) => typeof url === "string" && /^[a-z]+:|^\/\//i.test(url) && !(host && url.startsWith(`https://${host}/`));

/** Container signature of the two accepted video types (first 12 bytes). */
export function looksLikeVideo(head: Uint8Array, contentType: string): boolean {
  if (contentType === "video/mp4") return String.fromCharCode(...head.slice(4, 8)) === "ftyp";
  if (contentType === "video/webm") return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
  return false;
}
