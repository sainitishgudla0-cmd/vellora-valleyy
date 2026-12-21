"use client";
import { adminApi, errorText } from "../api";
import { MAX_IMAGE_BYTES, MAX_IMAGE_EDGE, MAX_VIDEO_BYTES, VIDEO_TYPES } from "@/lib/media/rules";

export interface MediaItem {
  id: string;
  kind: "image" | "video";
  url: string;
  name: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
}
export type UploadMode = "blob" | "local" | "off";

/** Phone photos are often larger than one request may be: shrink them here first (WebP keeps transparency). */
async function shrink(file: File): Promise<File> {
  if (file.size <= MAX_IMAGE_BYTES) return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new Error("This file could not be read as a photo. Use JPG, PNG or WebP.");
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.9, 0.75, 0.6]) {
    // Safari cannot write WebP and falls back to PNG, so a JPEG is tried when the result is still too large
    for (const type of ["image/webp", "image/jpeg"]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
      if (blob && blob.size <= MAX_IMAGE_BYTES) return new File([blob], file.name, { type: blob.type });
    }
  }
  throw new Error("This photo is too large. Please use one under 4 MB.");
}

/** Uploads one photo or video and returns its library entry. Throws an Error with a message for the person. */
export async function uploadMedia(file: File, mode: UploadMode, onProgress: (percent: number) => void): Promise<MediaItem> {
  if (mode === "off") throw new Error("Uploads are not set up yet: connect a Vercel Blob store to this project.");
  const ext = VIDEO_TYPES[file.type];
  if (file.type.startsWith("video/")) {
    if (!ext) throw new Error("Use an MP4 or WebM video.");
    if (file.size > MAX_VIDEO_BYTES) throw new Error("Videos can be up to 60 MB.");
    if (mode === "blob") {
      const { uploadPresigned } = await import("@vercel/blob/client");
      const blob = await uploadPresigned(`media/${crypto.randomUUID()}.${ext}`, file, { access: "public", contentType: file.type, handleUploadUrl: "/api/admin/media/upload-url", multipart: file.size > 20 * 1024 * 1024, onUploadProgress: (p) => onProgress(Math.round(p.percentage)) }).catch(() => {
        throw new Error("The video could not be uploaded. Please try again.");
      });
      const r = await adminApi("POST", "/api/admin/media/video", { url: blob.url, name: file.name });
      if (!r.ok) throw new Error(errorText(r));
      return r.data.media as MediaItem;
    }
  }
  const form = new FormData();
  form.append("file", ext ? file : await shrink(file));
  const res = await fetch("/api/admin/media", { method: "POST", body: form }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (!res?.ok) throw new Error(data?.error ?? "The upload failed. Please try again.");
  return data.media as MediaItem;
}
