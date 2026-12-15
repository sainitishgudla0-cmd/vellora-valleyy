# ADR 0026 — One verified development database for local runs

- **Status:** accepted 2026-12-13
- **Context:** Local runs read `DATABASE_URL` from `.env.local`/`.env`, which held a non-Postgres value, so every page returned 500 (the layout reads the catalogue). Connection strings were pasted by hand, and once the production string (Neon `velora-valley-db` / `main`, `ep-silent-waterfall-aoncbb1n`) was offered as a dev URL. Neon's Console "Connect" dialog only displays strings; it does not configure a local project.
- **Decision:**
  - The only local database is pinned in `config/dev-database.json` (project `empty-mode-98067643`, branch `demo-3d` = `br-morning-field-aokbz7r9`, endpoint `ep-empty-butterfly-aos3lce8`). Ids, not secrets; committed.
  - Credentials live once in `.env.development.local` (gitignored by `.env*`; Next.js ranks it above `.env.local` in development).
  - `scripts/dev-db.ts` (`dev:local`, `db:dev:*`): static URL checks, connect with wake-up retries (90 s), identity from the server's own `neon.project_id`/`branch_id`/`endpoint_id` on both pooled and direct connections, optional branch-name check through the Neon API (`NEON_API_KEY`), migration state, Prisma client freshness; only then start `next dev` or run the command with the verified variables. No fallback, ever. The shell environment is snapshotted before Prisma Client loads `.env`, and a conflicting shell `DATABASE_URL` is refused.
  - `src/lib/env/test-safety.ts` always refuses the known production endpoints as disposable targets.
- **Consequences:** a password reset in Neon means editing two lines of `.env.development.local`. The tool never baselines, migrates or resets on its own; `db:dev:migrate` still goes through `scripts/db-guard.ts`.

## Addendum 2026-12-13: connection retry and dev-server warm-up
- `src/lib/db.ts` retries Prisma connection failures through `src/lib/db-retry.ts` (P1001 any operation; P1002/P1017 reads only; 3 retries at 300/900/2700 ms; never inside interactive transactions). Neon autosuspend otherwise turned the first request after idle into HTTP 500 on every page (the layout reads the catalogue). Applies in all environments; it only adds bounded waiting before the same error would surface.
- `dev:local` warms the dev server by requesting `/` once Next is listening (`src/lib/env/dev-warmup.ts`), because Next.js 16.4.5 Turbopack falls into an endless "HMR hash mismatch" reload loop when a browser triggers the first page compile after only API routes were compiled. The warm-up is read-only, reports a 5xx instead of hiding it, and never changes what the browser receives.
