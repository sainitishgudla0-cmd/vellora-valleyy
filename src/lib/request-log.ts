import { log } from "@/lib/log";
import { REQUEST_ID_HEADER } from "@/lib/request-id";

/** `src/proxy.ts` does not run for this route, so an id header there would be whatever the client sent. */
const NO_PROXY_ID = "/api/admin/media";

/**
 * Wraps an API route handler and writes one `request.completed` line with its status and duration (until the response is
 * ready, not until a streamed body is fully sent). 5xx is logged at `warn`. A thrown error is logged as 500 and rethrown, so
 * Next still answers and `onRequestError` still reports it. Nothing about the response is changed. As in the proxy, the
 * path is logged without its query string, and no header, address or body is logged.
 */
export function withRequestLog<A extends unknown[], R extends Response>(handler: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args) => {
    const started = performance.now();
    let statusCode = 500;
    try {
      const res = await handler(...args);
      statusCode = res.status;
      return res;
    } finally {
      const req = args[0] as Request | undefined;
      if (req) {
        const path = new URL(req.url).pathname;
        log[statusCode >= 500 ? "warn" : "info"]("request.completed", {
          requestId: path === NO_PROXY_ID ? undefined : (req.headers.get(REQUEST_ID_HEADER) ?? undefined),
          method: req.method,
          path,
          statusCode,
          durationMs: Math.round(performance.now() - started),
        });
      }
    }
  };
}
