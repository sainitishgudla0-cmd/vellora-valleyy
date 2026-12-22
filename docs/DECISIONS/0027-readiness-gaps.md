# 0027 — Readiness gaps: error pages, request ids, catalogue limits, scanning

- **Date:** 2026-12-21 · **Status:** accepted (requested by the owner after a 20-point readiness review)
- **Error pages.** `src/app/error.tsx` (inside the normal header and footer, same design as the 404 page) and `src/app/global-error.tsx`
  (self-contained, for when the root layout itself fails). They show Next's digest as a reference, never the error text.
- **Request ids.** `src/proxy.ts` gives every API call a fresh id: `X-Request-Id` response header, one `request.received` log line, and
  `requestId` in `request.unhandled_error`. Client values are replaced. Not covered: pages (they have the digest), `/api/health`, and
  `/api/admin/media` (proxied bodies are buffered with a size cap). The proxy
  cannot see the response, so `withRequestLog` wraps every API handler except `/api/health` and writes `request.completed` with status and
  duration (5xx at `warn`). Received without completed means the function died or timed out. Other log events do not carry the id.
- **Limits.** `catalog` and `cart-validate`: 300 per 10 minutes per address, fail open. Generous because mobile networks share addresses.
- **Performance check in the gate.** `verify:full` runs `test:perf` (p95 budget 2 s, 40 simultaneous checkouts for 5 units). It is a
  regression and oversell check on one machine, not a load test of production.
- **Scanning.** CodeQL on every push and weekly; Dependabot weekly for minor and patch updates. Dependabot works by opening pull requests
  (to `backend/development`): the "no pull requests" rule is about our own work. Both the weekly scan and Dependabot start only once
  these files are on `main`. Dependabot *alerts* are a separate repository setting for an admin.
