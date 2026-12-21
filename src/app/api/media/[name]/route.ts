import { fail } from "@/lib/api";
import { readLocalFile } from "@/lib/media/storage";

const TYPES: Record<string, string> = { webp: "image/webp", mp4: "video/mp4", webm: "video/webm" };

/** Serves uploads of the dev/test disk store (ADR 0026). Always 404 in preview and production, where files are in Vercel Blob. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const body = await readLocalFile(name);
  if (!body) return fail("Not found", 404);
  return new Response(new Uint8Array(body), { headers: { "Content-Type": TYPES[name.split(".").pop()!], "Cache-Control": "public, max-age=31536000, immutable" } });
}
