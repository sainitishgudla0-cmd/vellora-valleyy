import { NextResponse, type NextRequest } from "next/server";
import { log } from "@/lib/log";
import { REQUEST_ID_HEADER } from "@/lib/request-id";

/**
 * API request log and request id. Every matched call gets a fresh id: forwarded to the route (so `onRequestError` can log
 * it), returned to the caller as `X-Request-Id`, and written in one `request.received` line. The id is always generated
 * here; a value sent by the client is replaced, so it cannot forge log correlation. The path is logged without its query
 * string (tokens travel there), and no header, address or body is logged. Not an access-control layer: routes do that.
 */
export function proxy(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const headers = new Headers(req.headers);
  headers.set(REQUEST_ID_HEADER, requestId);
  log.info("request.received", { requestId, method: req.method, path: req.nextUrl.pathname });
  const res = NextResponse.next({ request: { headers } });
  res.headers.set(REQUEST_ID_HEADER, requestId);
  return res;
}

/**
 * Left out: the uptime probe (noise), and the multipart upload route, because Next buffers the body of proxied requests
 * with a size cap and the dev/test disk store accepts videos above it.
 */
export const config = { matcher: ["/api/((?!health$|admin/media$).*)"] };
