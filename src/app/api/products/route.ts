import { getProducts, parseCatalogQuery } from "@/lib/catalog";
import { fail, json } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { withRequestLog } from "@/lib/request-log";

export const dynamic = "force-dynamic";

export const GET = withRequestLog(async function GET(req: Request) {
  // generous: mobile networks put many shoppers behind one address
  if (!(await rateLimit("catalog", 300, 10 * 60_000))) return fail("Too many requests. Please try again later.", 429);
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const products = await getProducts(parseCatalogQuery(sp));
  return json({ count: products.length, products });
});
