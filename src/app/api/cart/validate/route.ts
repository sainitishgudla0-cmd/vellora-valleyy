import { z } from "zod";
import { db } from "@/lib/db";
import { fail, json, parseBody } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { effectiveInStock } from "@/lib/inventory/availability";
import { withRequestLog } from "@/lib/request-log";

const schema = z.object({ variantIds: z.array(z.string().max(40)).max(60) });

/** Returns current price / availability for the variants in a client cart. */
export const POST = withRequestLog(async function POST(req: Request) {
  // generous: mobile networks put many shoppers behind one address
  if (!(await rateLimit("cart-validate", 300, 10 * 60_000))) return fail("Too many requests. Please try again later.", 429);
  const parsed = await parseBody(req, schema);
  if ("response" in parsed) return parsed.response;
  const variants = await db.variant.findMany({
    where: { id: { in: parsed.data.variantIds } },
    include: { product: { select: { active: true } } },
  });
  return json({
    variants: variants.map((v) => ({ id: v.id, price: v.price, mrp: v.mrp, available: effectiveInStock(v) && v.product.active })),
  });
});
