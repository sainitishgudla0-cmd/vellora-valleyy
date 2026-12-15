# Database runbook

Operator-only procedures. Agents must not run anything in the "production" sections (CLAUDE.md, hard rule 2).

## Commands (all `db:*` writes are guarded by `scripts/db-guard.ts`)
| Command | What | Allowed targets |
|---|---|---|
| `db:generate` | Prisma client | no DB |
| `db:migrate:dev -- --name x` | create and apply a migration | disposable only |
| `db:migrate:deploy` | apply pending migrations | disposable only |
| `db:migrate:deploy:production` | apply pending migrations | production, with `APP_ENV=production` + `CONFIRM_PRODUCTION_DB_HOST=<host>` |
| `db:migrate:status` | read-only status | any |
| `db:schema:diff` | read-only: live DB vs `schema.prisma` (exit 0 = identical, 2 = drift) | any |
| `db:baseline:sql` | offline SQL for the full schema | no DB |
| `db:seed` | catalogue upsert | disposable; production only with the same confirmation |
| `db:cleanup-tests` | delete `SMOKE TEST` rows (and all rate-limit counters) | disposable + `TEST_TARGET=disposable` |
| `db:restore-drill` | backup, restore into a scratch DB, verify (M9-T7) | disposable only |

## Current state (M1)
- `prisma/migrations/0_init` was generated **offline** from `schema.prisma` (`prisma migrate diff --from-empty`). It applies cleanly to an empty Postgres 16 and `db:schema:diff` reports no drift (verified on a throwaway DB).
- **Production has not been baselined.** It was created with `prisma db push` and has no `_prisma_migrations` table. `prisma migrate deploy` against it fails with **P3005** (schema not empty), which is a safe failure.
- Vercel builds on `backend/development` no longer run `db push` or the seed. **Production still builds from `main`, whose `vercel-build` runs `prisma db push` and the seed on every deploy (finding F01):** do not redeploy the current production project until `main` carries the DB-free build.

## Production baselining (before the first production migration, M9 or earlier)
1. **Freeze:** no deploys or admin edits during the window. Announce the window.
2. **Backup:** create a Neon branch from production (instant copy-on-write) named `pre-baseline-YYYYMMDD`, and take a `pg_dump --format=custom` of the production database to secure storage. Verify the dump restores into a scratch database.
3. **Compare against the baseline only (M11, F02):** production was created by `db push` from `main`'s schema, which is byte-identical to the schema `0_init` was generated from (commit `aaeb082`). Compare production with **that** schema, not with the whole migration history (which always differs by the 14 later migrations). With a direct (unpooled) production URL in a one-off shell, never in `.env`, and a temp file outside the repo:
   `git show aaeb082:prisma/schema.prisma > "$TMPDIR/schema-0_init.prisma"`
   `prisma migrate diff --from-url "$PROD_UNPOOLED" --to-schema-datamodel "$TMPDIR/schema-0_init.prisma" --script --exit-code`
   Expected: `-- This is an empty migration.` and exit 0 (read-only introspection). Exit 2 means production drifted from `main`'s schema: stop, write an ADR, reconcile with an explicit migration first. (Rehearsed 2026-11-15 on a disposable DB built from `0_init`: empty, exit 0; the old full-history command printed 132 DDL statements on the same DB.)
4. **Rehearse** on the Neon backup branch (real data): `prisma migrate deploy` must refuse with P3005; `prisma migrate resolve --applied 0_init`; `prisma migrate deploy` applies the 14 later migrations (M2-M11); `npm run db:migrate:status` up to date; `npm run db:schema:diff` no difference; run the app's read paths and a test order against it. Any data error (e.g. an unknown status string in the M2 enum cast) stops the release.
5. **Baseline production:** `APP_ENV=production CONFIRM_PRODUCTION_DB_HOST=<host> prisma migrate resolve --applied 0_init` (records the baseline only; no DDL). `npm run db:migrate:status` then lists the 14 pending migrations; deploy them with `db:migrate:deploy:production` (section below) **before** the app version that needs them.
6. **Rollback:** baselining writes only the `_prisma_migrations` row. Roll back by deleting that row, or by restoring the Neon backup branch.

## Baselining rehearsal script (M11 P2-T2)
`TEST_TARGET=disposable APP_ENV=test DATABASE_URL=<disposable> npm run db:baseline-rehearsal` replays steps 3-5 on scratch databases it creates next to the disposable one and drops afterwards: a `main`-shaped database (built from `0_init`) loaded with `main`-era rows for every status/payment combination `main` writes; step 3's diff is empty; `migrate deploy` before baselining fails with P3005 and changes nothing; `resolve --applied 0_init` then `deploy` applies all 14 later migrations; status up to date; no schema diff; every order keeps its id/number/total/statuses; the current client reads them; legacy orders stay `paymentMode` NULL. Then the failure path: an order holding `Pending` (legal in `main`'s text column, not in the enum) makes the M2 migration abort with its pre-check message, the table is untouched, and after fixing the row `migrate resolve --rolled-back 20261112021101_order_payment_enums` + `deploy` completes. Rehearsed 2026-11-20 on Postgres 16.13: 21/21 checks passed. It does **not** replace step 4 on a Neon clone of real production data (operator).

## Release compatibility matrix (M11 P2-T3)
Measured 2026-11-20 on disposable Postgres 16.13 with each version's own generated Prisma client.

| App \ schema | `main` schema (production today) | migrated (`0_init` + 14) |
|---|---|---|
| `main` @ `55aa848` (production today) | works | **broken**: every checkout fails (`Error converting field "status" … expected non-nullable type "String"`; nested order+items create rolls back), the admin order list fails; a single-row order create **commits and then throws**. Catalogue, price/stock edits, enquiries, newsletter still work. |
| backend (`backend/development`) | **broken**: order and admin queries fail (`Order.paymentMode`, `AdminUser` missing) | works |

Consequences:
- **The first cutover has no compatible overlap.** Migrate, then build and deploy the backend immediately; ordering is broken for the minutes in between (it cannot be pre-built: its build reads `Variant` columns `main`'s schema lacks). Procedure: `RELEASE.md` B0.
- **After the cutover, rolling the app back to `main` is not a rollback.** It needs the pre-migration database (Neon branch from B0) and loses anything written since; prefer fixing forward.
- **Within the backend line** (every migration after M2) migrations are additive, so the previous backend deployment keeps working on the newer schema and Vercel *Promote to Production* of the previous backend deployment is a valid rollback. `tests/unit/migration-safety.test.ts` enforces this: no drop/rename/type change/`SET NOT NULL`/truncate/delete, and no `NOT NULL` column without a default on an existing table, outside pinned exceptions (only the M2 enum cast).

## Future production migrations
- Additive migrations only. Destructive steps (drop, rename, type narrowing) need an ADR and an expand → migrate → contract plan across releases.
- Order: back up (Neon branch) → `db:migrate:deploy:production` → deploy the app version that needs it → `db:schema:diff` = no drift.
- Each migration's commit message and PROGRESS entry state its rollback (down SQL or restore point) in the description.

## Production catalogue sync (replaces the old deploy-time seed)
After reviewing `src/data/products.ts` changes:
`APP_ENV=production CONFIRM_PRODUCTION_DB_HOST=<host> DATABASE_URL=<prod pooled> DATABASE_URL_UNPOOLED=<prod direct> npm run db:seed`
This upserts products and variants and keeps admin-edited prices. Never pass `--reset-prices` in production without sign-off.

## M2-T1 enum migration `20261112021101_order_payment_enums` (operator notes)
Converts `Order.status` / `paymentMethod` / `paymentStatus` from TEXT to Postgres enums (ADR 0005). It locks `"Order"`, pre-checks every value, and aborts with the offending values and row counts if any row is outside the supported set (nothing is rewritten). One implicit transaction.
- **Before production:** Neon backup branch, then rehearse on it (`migrate deploy` there). If the pre-check aborts, inspect the listed rows; fix them with a reviewed one-off statement, never by loosening the migration.
- **Deploy order (breaking window):** run the migration, then deploy the app that has the regenerated Prisma client. The previous app build (string-typed client) cannot write the enum columns, so keep the window short and pause order intake meanwhile. Migrations are operator-run (`db:migrate:deploy:production`); builds never migrate.
- **Rollback** (only if no new enum values were written; values stay identical strings):
  ```sql
  ALTER TABLE "Order" ALTER COLUMN "paymentStatus" DROP DEFAULT;
  ALTER TABLE "Order" ALTER COLUMN "status" TYPE TEXT USING "status"::text,
    ALTER COLUMN "paymentMethod" TYPE TEXT USING "paymentMethod"::text,
    ALTER COLUMN "paymentStatus" TYPE TEXT USING "paymentStatus"::text;
  ALTER TABLE "Order" ALTER COLUMN "paymentStatus" SET DEFAULT 'unpaid';
  DROP TYPE "OrderStatus"; DROP TYPE "PaymentStatus"; DROP TYPE "PaymentMethod";
  DELETE FROM "_prisma_migrations" WHERE migration_name = '20261112021101_order_payment_enums';
  ```
  then redeploy the previous app build. Or restore the Neon backup branch.

## M2-T3..T5 migrations (`payment_attempts`, `order_payment_mode`, `payment_reconciliation`) — operator notes
All additive. `order_payment_mode` adds CHECK constraints (mode/method pairing; mock orders hold no Razorpay ids; Payment provider/mode pairing; mock payment ids `mock_pay_*`); existing orders keep `paymentMode = NULL` (unclassified). Rollback = drop the added constraints/columns/tables in reverse order after a Neon backup branch.
- **Deploy order for T5 (important):** migrations first, then the app. Orders placed *before* the app deploy have no `Payment` attempt and no `paymentMode`; if their customer pays during the window, `/verify` answers `409` (legacy_unclassified) and the payment must be reconciled by hand (check the Razorpay dashboard, then use the admin tools / a reviewed one-off). Keep the window short or pause online checkout.
- Run `npm run payments:reconcile` periodically (until M10 webhooks) and after any Razorpay incident.

## M2-T6 migration `manual_payment_confirmation` (operator notes)
Additive: `Payment.manualReference` (unique, request-only only via CHECK) and `OrderEvent.paymentReference`. Rollback: drop `Payment_manual_reference_request_only_check`, `Payment_manualReference_key` and the two columns.
- Legacy orders (mode NULL) and orders without a `Payment` row cannot be edited through the admin API. Reconcile such a payment by hand: check the Razorpay/cash records, then apply one reviewed statement per order that sets the payment status and inserts a matching `OrderEvent` (actorType `admin`, a reason naming the evidence) in one transaction. Never edit rows without an event.

## M3 migration `inventory_and_idempotency` (operator notes)
- Additive: three `Variant` columns (`trackInventory` default false, `stockQuantity`/`reserved` default 0), tables `InventoryMovement` and `IdempotencyKey`, enum `InventoryReason`, index `Order(status, createdAt)`, and CHECK constraints (not shown by `migrate diff`). Existing variants keep the manual `inStock` flag, so deploying changes no behaviour. Deploy the migration **before** the app that reads the new columns.
- **Rollback:** drop the two CHECKs, the two tables, the enum, the index and the three columns (only before tracking is used; afterwards the ledger is the record of stock).
- **Enabling tracking for a variant** (admin API): `PATCH /api/admin/variants/<id>` with `{"trackInventory":true,"reason":"Start counting","stockAdjust":{"delta":<opening count>,"reason":"Opening stock count"}}`. Count physical stock first; units already promised to open pay-on-delivery orders placed before tracking are **not** reserved, so add them to the count only after those orders ship.
- **Expiry job:** set `CRON_SECRET` (24+ random characters) in the deployment environment, then add a cron to `vercel.json` once the plan allows the schedule, e.g. `"crons":[{"path":"/api/internal/orders/expire","schedule":"*/15 * * * *"}]` (Hobby plans accept daily schedules only; an unsupported schedule fails the deploy). Until then expiry can be run by calling the route with the bearer token. `PAYMENT_WINDOW_MINUTES` is optional (default 60).
- **Health check:** SUM of `InventoryMovement.stockDelta`/`reservedDelta` per variant must equal `Variant.stockQuantity`/`reserved` (`findLedgerDrift` in `src/lib/inventory/ledger.ts`). A mismatch means something wrote the counters outside the ledger.
- Orders cancelled after dispatch do **not** restock; adjust by hand when goods come back.

## M4 migration `admin_auth` and first owner (operator notes)
- Additive: tables `AdminUser`, `AdminSession`, `AuditLog`, enum `AdminRole`, two CHECKs. Deploy the migration **before** the app that reads them. **Rollback:** drop the three tables and the enum (audit history is lost).
- Deploying the app invalidates every existing admin cookie (they were stateless); staff sign in again. The shared-password login keeps working while `ADMIN_PASSWORD` is set, so the dashboard form is not locked out during rollout.
- **Create the first owner** (once, from a trusted machine with the production `DATABASE_URL` and the explicit production confirmation the guard asks for): `npm run admin:bootstrap -- --email you@example.com --name "Your Name"` (password via the hidden prompt, or `ADMIN_BOOTSTRAP_PASSWORD` for the single command; unset it afterwards). It refuses if an owner already exists.
- **Add staff** as the owner: sign in with `POST /api/admin/login { email, password }`, then `POST /api/admin/users` (use the returned cookie). Share the initial password out of band; the person changes it with `POST /api/admin/account/password`.
- **Owner recovery** (lost password, locked out, account disabled): `npm run admin:bootstrap -- --reset --email owner@example.com`. Ends all of that owner's sessions, clears the lock, re-activates the account. Needs database access; there is no email reset.
- **Retire the shared password** (the login form now accepts an email): first make sure every person has an account (Team tab or `POST /api/admin/users`) and the owner can sign in, then set `ADMIN_LEGACY_LOGIN=off`, later remove `ADMIN_PASSWORD`. Live legacy sessions end immediately. `scripts/smoke-test.ts` and the UI test use the shared password; they must keep `ADMIN_PASSWORD` set on their own disposable server.
- `SESSION_SECRET` (24+ chars) now keys the session-token hash: changing it signs everyone out. `ADMIN_ALLOWED_ORIGINS` (comma-separated origins) is only needed if the admin is served from a host other than the one the browser addresses (a proxy that rewrites `Host`).
- Lockout: 5 wrong passwords = 15 minutes; an owner can unlock with `PATCH /api/admin/users/<id> { "unlock": true }`.

## M5 migration `customer_accounts` (operator notes)
- Additive: tables `Customer`, `CustomerSession`, `Address`, `OtpChallenge`, `ConsentRecord`; nullable `Order.customerId` (existing orders stay guest orders, FK `ON DELETE SET NULL`); index `Order(customerId, createdAt)`; a partial unique index (one default address per customer) and a CHECK on the attempt counter. Deploy the migration **before** the app. **Rollback:** drop the FK/column on `Order`, the five tables and the index (customer data is lost).
- **Customer sign-in is off in production until M7** (no real OTP sender): `POST /api/account/otp/request` answers 503. Do **not** set `CUSTOMER_OTP_MODE=mock` outside development/test; `npm run env:check` fails the build if you do. `SESSION_SECRET` also keys the customer token and code hashes: changing it signs every customer out and invalidates pending codes.
- **Privacy requests:** customers can export and delete through the API. For a request received by other means (email), an operator can run the same functions in `src/lib/account/erasure.ts`; deletion is refused while the person has open orders. Retention of order records is a business/legal decision (ADR 0013).
- Old sign-in challenges are deleted opportunistically (24 h); expired sessions are simply ignored.

## M6 migration `wholesale` (operator notes)
- Additive: tables `PriceList`, `PriceListItem`, `VariantWholesale`, `BusinessAccount`, `Quote`, `QuoteItem`, `QuoteEvent`; enums `BusinessAccountStatus`, `PaymentTerms`, `QuoteStatus`; nullable `Order.businessAccountId`; a partial unique index (one live account per GSTIN) and CHECKs on prices, quantities and quoted totals. Existing orders and all retail behaviour are unchanged. Deploy the migration **before** the app. **Rollback:** drop the FK/column on `Order`, the tables and enums (business data is lost).
- **Wholesale is dormant in production until customer sign-in works (M7).** Staff can still prepare: create price lists and MOQs, and convert business enquiries (`POST /api/admin/enquiries/[id]/convert`); an account created from an enquiry attaches to the person when they first sign in with that email.
- Setting up a buyer: create a price list, add tiers per variant (`PUT .../price-lists/<id>/items`), approve the account with terms and the list (`PATCH .../wholesale/accounts/<id>`). Closing an account cancels its open quotes. Credit limits are checked at order creation; prepaid orders must be paid before dispatch by process (no system block).
- Quote expiry runs in the same scheduled job as order expiry (`/api/internal/orders/expire`, `quotesExpired` in its counts); accepting also checks the clock, so a missed run cannot let an expired quote through.

## M7 migration `gst_shipping_invoices_outbox` (operator notes)
- Additive: nullable GST snapshot columns on `OrderItem` and `Order` (existing rows stay NULL), tables `TaxRate`, `InvoiceSeries`, `Invoice`, `ShippingRule`, `Shipment`, `ShipmentEvent`, `OutboxMessage`, enums `ShipmentStatus` and `OutboxStatus`, and CHECKs (snapshot parts add up exactly; CGST/SGST never with IGST; invoice totals; invoice number at most 16 characters; shipping rule values). Deploy the migration **before** the app. **Rollback:** drop the new tables/enums and the added columns (issued invoices would be lost: only before the first real invoice).
- **Before issuing the first real invoice (business/accountant tasks):**
  1. Set `SELLER_GSTIN` (and `SELLER_LEGAL_NAME`) in the deployment environment. It must be valid and start with the registered state's code (37 for Andhra Pradesh) or `env` resolution refuses invoices.
  2. Have the accountant sign off the GST rate for every HSN code in the catalogue (see `src/data/products.ts`) and the `DELIVERY` rate if a delivery fee is charged, then enter them: `POST /api/admin/tax-rates {"code":"08041020","rateBp":500,"effectiveFrom":"2026-04-01"}` (owner). Rates are append-only; a change of rate is a new row with a later date.
  3. Have the accountant review the rounding rule (per line, round half up, SGST takes the odd paisa) against `tests/unit/gst-core.test.ts`. Decide whether e-invoicing (IRN) applies; it is not implemented.
  4. Orders placed before rates exist work normally; their tax is computed from the rates in force on the order date when the invoice is issued.
- Invoice numbers are gap-free: never delete an `Invoice` row. A mistaken invoice needs a credit note (not built yet). The series restarts each financial year (April).
- **Shipping:** with no shipping rules the shop serves every pincode at the site's default fee, as before. Adding the first active rule switches the shop to "a pincode needs a matching rule"; add a catch-all rule (empty prefix) to keep serving everywhere. Check the public answer with `GET /api/shipping/quote?pincode=`.
- **Notifications are off in production** (`NOTIFY_MODE` unset): nothing is queued or sent, and `NOTIFY_MODE=mock` fails `env:check` there. Turning them on needs a real email provider adapter (not written: the provider is the business's choice; SMS also needs DLT registration) and then a cron entry for `/api/internal/outbox/process` (e.g. every minute; plan permitting) with `CRON_SECRET`. Because nothing is queued while notifications are off, enabling them later never sends a backlog.

## M8 (no migration) — what changed for operators
- No database change. New customer pages `/account` and `/account/orders/[number]` exist but are linked from nowhere until the business decides where (header/footer/order confirmation). Sign-in is unavailable in production until a real email sender exists, and says so.
- The checkout now shows the delivery fee for the entered pincode (live, from the shipping rules) and sends an `Idempotency-Key` with each distinct order request. With no shipping rules nothing visible changes ("To be confirmed").
- Guest and signed-in customers can download their tax invoice from the order page once staff issue it; tracking appears once a shipment is recorded.
- CI now runs the browser suite inside `verify:full`; a failing run uploads Playwright traces as an artifact.

## M9 migration `rate_limit_buckets` and operator notes
- **Migration `20261118090000_rate_limit_buckets`:** one new table `RateLimitBucket(key, count, resetAt)` plus an index. Additive, no backfill, no locks on existing tables. **Rollback:** `DROP TABLE "RateLimitBucket"` is safe at any time; the app then falls back to per-instance limits (it logs `rate_limit.database_unavailable` once a minute). Order as usual: migrate first, then deploy.
- The table holds short-lived counters keyed by an HMAC of the client IP (no addresses). Expired rows are purged opportunistically; an empty or truncated table only resets the windows.
- **New settings:** `PRODUCTION_DB_HOSTS` (every scope; see `RELEASE.md` A2), `RATE_LIMIT_STORE` (optional), `LOG_LEVEL` (optional). `npm run env:check` now also reports "database isolation ok".

## Backup and restore drill (M9-T7)
`npm run db:restore-drill` (disposable source only; needs `pg_dump`/`pg_restore`/`psql` on PATH or `PG_BIN`) takes a custom-format dump, restores it into a new scratch database on the same server, and checks: every table present, per-table row count and an order-independent content checksum equal, applied-migration count equal, constraint and index counts equal, `prisma migrate status` up to date and no schema drift on the copy. It prints dump and restore timings and drops only the scratch database it created. It exits 1 on any difference (a tampered copy was confirmed to fail it).
- **Evidence (2026-11-12, local Postgres 16.13, Node 24):** 34 tables, 13 migrations, all checks passed; dump 0.3 s and restore 0.4 s for an 11.6 MB database (0.1 MB archive). That proves the procedure and the verification, not production timing.
- **Production drill (operator):** (1) Neon console: create a branch from production at a chosen past time (point-in-time) or from now; (2) point a scratch `DATABASE_URL` at that branch in a one-off shell, never in `.env`; (3) `npm run db:migrate:status` must say up to date and `npm run db:schema:diff` no difference; (4) compare row counts of `Order`, `Invoice`, `Payment`, `Customer`, `InventoryMovement` with production for the restore point; check the newest `Invoice.number` per financial year equals the counter; (5) run the read-only paths (`/api/products`, an order page) against a local server using that branch; (6) delete the branch; (7) record the date, the restore point used, and the elapsed time in `PROGRESS.md`. Targets: `RELEASE.md` D.

## M10 migration `m10_refunds_webhooks`
`20261119090000_m10_refunds_webhooks` adds `Refund` (the refund ledger, integer paise, CHECK amount > 0 and currency INR, unique `providerRefundId` and `(paymentId, requestKey)`), `WebhookEvent` (unique `(provider, eventId)`, no payload) and three enums. Additive: no existing table or column changes, so the previous application version keeps working and rollback is "deploy the old app" (the new tables stay, unused). Apply before the app (`RELEASE.md` B5). Rows in `Refund` are financial records: never delete them (the app never does; only `ON DELETE CASCADE` from a deleted test order removes them on a disposable database). The migration row was renamed from the generated timestamp so it sorts after the M9 migration, as in M9.

## Local development database (ADR 0026)
- `npm run dev:local` starts the app only after proving the database is `velora-valley-db` / `demo-3d` (`config/dev-database.json`); `npm run db:dev:check` runs the same checks without starting anything.
- Credentials: `.env.development.local` only (gitignored). After a Neon password reset: Neon Console → Connect → branch `demo-3d` → copy the pooled string into `DATABASE_URL` and the direct one (pooling off) into `DATABASE_URL_UNPOOLED`.
- `db:dev:status` (read-only), `db:dev:migrate` and `db:dev:seed` run the normal guarded scripts with the verified variables; Prisma CLI also loads `.env`, but variables already set by the tool take precedence (verified 2026-12-13: status reported the demo-3d host).
- 2026-12-13: `demo-3d` was created by `db push` from a schema outside this repository's history: compared with `0_init` it has extra tables `Customer` (with `passwordHash`) and `CustomerSession` and `Order.customerId`. `migrate resolve --applied 0_init` is therefore NOT safe as-is (migration `customer_accounts` would fail on `CREATE TABLE "Customer"` after migrations 2-9 had applied). Resolved 2026-12-13 with the owner's approval (Option 1, backup branch `pre-recovery-demo3d-20261213`): the obsolete password-based `Customer`/`CustomerSession` tables and `Order.customerId` were dropped in one identity-checked transaction (0 orders linked, 0 live sessions), the diff against `0_init` was then empty, `0_init` was resolved, the 14 later migrations applied, the seed run; `migrate status` up to date, `db:schema:diff` no difference. Report: `docs/reports/dev-environment-report-2026-12-13.pdf`.
- **Caution:** `db:cleanup-tests` deletes every row with the `SMOKE TEST` / `smoke.` markers, including rows left by test runs before you started. On `demo-3d` (2026-12-13) it removed 3 pre-existing orders, 2 enquiries and 1 subscriber that carried the markers. Count marker rows before a test run and compare.
- Windows PowerShell with the default `Restricted` execution policy cannot run `npm` (npm.ps1); use `npm.cmd run dev:local`, or allow scripts for your user (`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, your decision).
- **Endless reload / "loader never finishes" in dev (2026-12-13).** Two causes, both fixed for `dev:local`:
  1. Neon compute waking from autosuspend made the first query fail with P1001; `layout.tsx` reads the catalogue, so every page answered 500, and Turbopack then forces reloads while recovering from the server error. `src/lib/db.ts` now retries connection failures (`src/lib/db-retry.ts`: P1001 for any operation, P1002/P1017 for reads only, 300/900/2700 ms, never inside a transaction) and logs `db.connection_retry`.
  2. Next.js 16.4.5 (Turbopack dev) answers every HMR connect with `reloadPage: "HMR hash mismatch"` when the first page it compiles is requested by a browser after only API routes were compiled (for example a tab left open across a restart that posts `/api/cart/validate` first, or a health-check `curl` of an API route). Reproduced 4/4 on a fresh server; a page compiled first prevents it. `dev:local` therefore requests `/` itself as soon as Next is listening (`src/lib/env/dev-warmup.ts`) and prints `✓ warm-up done`: open the site after that line. A plain `next dev` has no warm-up; if the loop appears there, stop the server and use `dev:local`. Next.js was upgraded to 16.5.1 on 2026-12-13 (owner approved): the API-first sequence no longer loops there (2/2 fresh servers); the warm-up stays as a safeguard.
