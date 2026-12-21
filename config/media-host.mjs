/**
 * The one remote host uploaded media may come from (ADR 0026): the public host of this project's Vercel Blob store.
 * Derived from the store's own environment variables, so image loading, CSP and URL validation can never drift apart,
 * and nothing is opened up while no store is connected. Plain ESM: next.config.mjs and unit tests both import it.
 */
export function blobStoreHost(env = process.env) {
  const fromId = (env.BLOB_STORE_ID ?? "").trim().replace(/^store_/, "");
  const fromToken = (env.BLOB_READ_WRITE_TOKEN ?? "").trim().split("_")[3] ?? "";
  const id = fromId || fromToken;
  return /^[A-Za-z0-9]{6,40}$/.test(id) ? `${id.toLowerCase()}.public.blob.vercel-storage.com` : null;
}

/** Where the browser sends a video upload (presigned Blob API URLs). */
export const BLOB_UPLOAD_ENDPOINT = "https://vercel.com/api/blob/";
