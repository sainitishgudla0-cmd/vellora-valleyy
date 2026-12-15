/**
 * Dev-server warm-up for `npm run dev:local` (ADR 0026). Pure: fetch and sleep are injected.
 *
 * Next.js 16.4.5 (Turbopack dev) falls into an endless full-page reload loop ("HMR hash mismatch" on every HMR
 * connect) when the first page it compiles is requested by a browser after only API routes have been compiled, for
 * example a tab left open across a restart that posts /api/cart/validate first, or a health check. The intro loader
 * then restarts forever and no content appears. Compiling one page before anyone else reaches the server avoids it
 * (reproduced and verified 2026-12-13, see docs/RUNBOOK-DATABASE.md). The warm-up is a plain read-only GET of "/".
 */
export type WarmupResult = { ok: true; status: number; attempts: number } | { ok: false; reason: string; attempts: number };

export async function warmUpDevServer(
  baseUrl: string,
  deps: { fetch: (url: string) => Promise<{ status: number }>; sleep: (ms: number) => Promise<void> },
  opts: { attempts?: number; intervalMs?: number } = {},
): Promise<WarmupResult> {
  const attempts = opts.attempts ?? 240;
  const intervalMs = opts.intervalMs ?? 250;
  for (let i = 1; i <= attempts; i++) {
    try {
      const { status } = await deps.fetch(`${baseUrl}/`);
      // Any HTTP answer means the page was compiled; a 5xx is reported, never hidden.
      return status < 500 ? { ok: true, status, attempts: i } : { ok: false, reason: `GET / answered HTTP ${status}`, attempts: i };
    } catch {
      // not listening yet
    }
    await deps.sleep(intervalMs);
  }
  return { ok: false, reason: "server did not answer", attempts };
}
