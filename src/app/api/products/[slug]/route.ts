import { getProduct } from "@/lib/catalog";
import { fail, json } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { withRequestLog } from "@/lib/request-log";

export const dynamic = "force-dynamic";

export const GET = withRequestLog(async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await rateLimit("catalog", 300, 10 * 60_000))) return fail("Too many requests. Please try again later.", 429);
  const product = await getProduct((await params).slug);
  return product ? json({ product }) : fail("Product not found", 404);
});
