/**
 * Retry of transient database CONNECTION failures (pure; used by src/lib/db.ts).
 *
 * Neon suspends an idle compute; the first query while it wakes can fail at once with "Can't reach database server"
 * (P1001), which rendered the whole storefront as HTTP 500 (layout.tsx reads the catalogue) and, in `next dev`, left
 * Turbopack's error-recovery reload looping. A short retry lets the compute finish waking instead.
 *
 * Safety: only failures where the statement can NOT have run are retried for every operation (the connection was never
 * established). A dropped connection or timeout (P1017/P1002) may hit a write after it committed, so those are retried
 * for reads only. Never inside an interactive transaction (the caller decides; see db.ts). Everything else is rethrown.
 */
export const NOT_CONNECTED_CODES = new Set(["P1001"]);
export const READ_RETRY_CODES = new Set(["P1001", "P1002", "P1017"]);
export const READ_ACTIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

/** Prisma connection error code of `e`, also when Prisma omits the code (it does for some raw/initialisation paths). */
export function connectionErrorCode(e: unknown): string | undefined {
  const err = e as { code?: unknown; errorCode?: unknown; message?: unknown } | null;
  const code = typeof err?.code === "string" ? err.code : typeof err?.errorCode === "string" ? err.errorCode : undefined;
  if (code) return code;
  const msg = typeof err?.message === "string" ? err.message : "";
  if (msg.includes("Can't reach database server")) return "P1001";
  if (msg.includes("Server has closed the connection")) return "P1017";
  return undefined;
}

export function isRetryable(e: unknown, action: string | undefined): boolean {
  const code = connectionErrorCode(e);
  if (!code) return false;
  if (NOT_CONNECTED_CODES.has(code)) return true;
  return READ_RETRY_CODES.has(code) && action !== undefined && READ_ACTIONS.has(action);
}

export interface RetryOptions {
  /** total attempts including the first (default 4: about 0.3 + 0.9 + 2.7 s of waiting) */
  attempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (info: { attempt: number; code: string | undefined; delayMs: number }) => void;
}

export async function withConnectionRetry<T>(run: () => Promise<T>, action: string | undefined, opts: RetryOptions = {}): Promise<T> {
  const attempts = opts.attempts ?? 4;
  const base = opts.baseDelayMs ?? 300;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (e) {
      if (attempt >= attempts || !isRetryable(e, action)) throw e;
      const delayMs = base * 3 ** (attempt - 1);
      opts.onRetry?.({ attempt, code: connectionErrorCode(e), delayMs });
      await sleep(delayMs);
    }
  }
}
