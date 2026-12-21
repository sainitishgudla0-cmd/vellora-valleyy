# API contracts

Canonical inventory of `src/app/api/**`. Update this file in the same commit as any contract change. Money is integer **paise**. Errors are `{ error: string, fields?: Record<string,string> }` (`src/lib/api.ts`); 422 means Zod validation, with `fields`.

**Rate limits (M9-T4, M11 P1-T6, ADR 0022):** per-IP fixed windows shared across instances through Postgres. If that store is unreachable, credential, one-time-code, payment, order, account and wholesale-write routes answer `429` (fail closed); only the public delivery quote, invoice download, enquiry and newsletter routes fall back to per-instance counters. Policy table: `RATE_LIMIT_POLICY` in `src/lib/rate-limit.ts`.

## Public

### `GET /api/products`
Query: `q` (≤80 chars), `category` (comma list of category slugs), `sort` (`featured|price-asc|price-desc|name`), `max` (rupees). → `200 { count, products: ProductView[] }` (`src/data/types.ts`). Active products only. *Used by tests only; pages call `src/lib/catalog.ts` directly.*

### `GET /api/products/[slug]`
→ `200 { product: ProductView }` · `404`.

### `POST /api/cart/validate`
Body `{ variantIds: string[] (≤60, each ≤40) }` → `200 { variants: { id, price, mrp, available }[] }` (unknown ids omitted). `available` is derived from units for inventory-tracked variants (M3), the manual flag otherwise; counts are never returned. No rate limit.

### <a id="post-apiorders"></a>`POST /api/orders`
Rate limit 10 per 10 min per IP. Body = `orderSchema` (`src/lib/validation.ts`): customer fields (Indian mobile, 6-digit pincode, state enum) + `paymentMethod: "cod"|"razorpay"` + `items: { variantId, quantity 1..50 }[]` (1..60). Prices, totals, status, provider and payment mode are server-side only: unknown body fields are ignored.
Every order is created with its `Payment` attempt in one insert (M2-T5, ADR 0009).
- **COD (all modes)** `201 { order: { number, token, total } }`: status `pending_confirmation`, `paymentMode=request_only`, one `request_only` attempt (unpaid). Never marked paid automatically.
- **Razorpay (`razorpay_test|razorpay_live`)** `201 { order, payment: { provider: "razorpay", keyId, orderId, amount, currency } }`: status `awaiting_payment`; the gateway order is created after the order/attempt exist, its id/amount/currency are validated and stored on the attempt and `Order.razorpayOrderId`.
- **Mock (`PAYMENT_MODE=mock`, development/test only)**: the `razorpay` method creates a mock order: `201 { order, payment: { provider: "mock", orderId, amount, currency, mock: true, label: "MOCK — no money moved" } }`. No key, signature or confirm credential is ever returned. The storefront does not offer this method in mock mode (`onlinePaymentsEnabled()` is false there); it is exercised by `npm run payments:mock-checkout`.
- `400` method unavailable (online method while online payments are off) · `409` item unavailable or unknown · `422` (also, since M12: duplicate lines for one variant that add up to more than 50 units are refused with `fields.items`, never truncated; an order whose total does not fit the money columns, above ₹2,14,74,836.47) · `429` · `500`.
- `502 { error }` gateway failure: *definite* (gateway refused, or its answer disagreed on amount/currency/shape): order `cancelled`, attempt `failed`, "No money has been taken". *Unknown outcome* (timeout, 5xx, 429, lost response, failure persisting the reference): `502 { error, orderNumber }`, order kept `awaiting_payment`, attempt flagged `needsReconciliation`; no gateway reference is ever returned to the client, so nothing can be paid. Resolved by `npm run payments:reconcile`.
- **Shipping and GST (M7, ADR 0015):** an order's pincode is checked against the shipping rules (`422 { error: "Sorry, we do not deliver to this pincode yet." }`, nothing created); with no active rule the legacy behaviour is unchanged. The delivery fee comes from the matching rule. Each line also carries a GST snapshot (not in the response). Order notifications are queued in the same transaction.
- **Stock (M3, ADR 0011):** for inventory-tracked variants the units are held in the same transaction as the order. `409 { error }` names the product and variant (`Only 2 of <name> (250g) left in stock…` / `<name> (250g) is out of stock.`) and nothing is created or held. Untracked variants behave as before. Order-number collisions are retried (max 3) before a `503`.
- **`Idempotency-Key` header (optional, M3):** 16-128 chars `[A-Za-z0-9_-]`, else `400`. Same key + same body within 24 h replays the first response (`201`, or the stored `502`) with header `Idempotent-Replayed: true`, creating nothing; same key + different body `422`; a request still being processed `409` + `Retry-After: 2`. A refused order (409) does not consume the key. Without the header every request is an independent order, as before. Only a hash of the key is stored.
- **Wholesale (M6) is a separate path:** `/api/orders` never applies wholesale prices, MOQ or the business account, even for an approved buyer; see `/api/business/*` below.
- **Signed-in shoppers (M5):** with a valid `vv_customer` cookie the order is linked to the account (`Order.customerId`, from the cookie only; body fields are ignored). A missing or invalid cookie is a normal guest order. Response unchanged.
- Unpaid online orders are cancelled after the payment window (default 60 min) by the expiry job below, which releases their stock.

### <a id="payment-verify"></a>`POST /api/payments/razorpay/verify`
Rate limit 20 per 10 min per IP. Body `{ orderNumber, token, razorpay_order_id, razorpay_payment_id, razorpay_signature }`. An order becomes paid only after validation against server records, a valid signature, **and** a server-side gateway lookup showing the payment `captured` for this gateway order with exactly the stored amount and INR.
| Condition | Response | DB write |
|---|---|---|
| order unknown, token wrong, not a Razorpay order (COD, mock, no gateway reference), gateway order id mismatch | `404` | none |
| online payments not configured / invalid config / server not in a Razorpay mode | `503` | none |
| `paymentMode` NULL (legacy, unclassified) · mode differs from the server's · no matching attempt · cancelled or not `awaiting_payment` · amount/currency mismatch · different payment id already paid · payment id belongs to another order/attempt | `409` (logged by order number + code) | none |
| invalid signature | `400` | **none**, and no gateway call |
| gateway says `authorized`/`created` | `202 { ok: false, pending: true }` | attempt flagged for reconciliation; order unchanged |
| gateway unreachable (timeout, 5xx, 429) | `503` | attempt flagged; order unchanged; retry is safe |
| payment unknown to the gateway, or gateway order/amount/currency differs | `409` | attempt flagged (`gateway_mismatch`); order unchanged |
| gateway says `failed` | `400` | attempt and payment `unpaid -> failed` via the state machine (never overwrites paid); order stays `awaiting_payment` |
| `captured`, all checks pass | `200 { ok: true }` | one transaction: attempt `paid` + `transitionOrder` (`awaiting_payment -> paid`, payment `-> paid`, actor `gateway/razorpay`, `OrderEvent`) |
| repeat of the same payment | `200 { ok: true, alreadyVerified: true }` | none |
| concurrent identical requests | all `200`, exactly one transition | one event |
Client (`CheckoutForm`) treats any non-2xx as "payment not completed" (`&payment=failed`); a `202` shows the normal order page (status "Awaiting payment"). Webhooks, reconciliation and refunds are below (M10); the browser callback and the webhook share one code path, so whichever arrives first wins and the other is a no-op.

### `POST /api/enquiries`
Rate limit 6 per 10 min. Body `enquirySchema`: `type: contact|business`, `name`, `email`, `phone?`, `company?`, `city?`, `interest?` (required with `phone` for business: `distributor|retail|bulk|horeca|export|franchise`), `message` 10..2000, `website` honeypot. → `201 { ok, id }` (honeypot: `201 { ok }` and nothing stored) · `422` · `429`.

### `POST /api/newsletter`
Rate limit 8 per 10 min. `{ email }` → `201 { ok }` (idempotent) · `422` · `429`.

### <a id="test-environment"></a>`GET /api/internal/test-environment` (M1)
Write-capable test handshake. **`404` whenever `APP_ENV` resolves to production or preview** (or is contradictory). Otherwise `200 { appEnv, testWritesAllowed: boolean, reasons: string[] }`; `testWritesAllowed` is true only with `TEST_TARGET=disposable` and a loopback or `DISPOSABLE_DB_HOSTS` database. Never returns credentials.

### `GET /api/internal/test-environment/otp?email=` (M8, tests only)
For browser tests, which cannot read an email: the newest mock sign-in code for an address (`200 { code }`). **`404` everywhere except a server that is `APP_ENV` development/test AND `CUSTOMER_OTP_MODE=mock` AND declares a disposable database** (so never preview/production, where mock mode is refused by `env:check`); also `404` for an address with no code. Never returns anything on a real deployment.

### `GET /api/health` (M9, uptime probe)
`200 { ok: true }` when the app can run `SELECT 1` against its database within 3 s, otherwise `503 { ok: false }`. Public, never cached (`Cache-Control: no-store`), and deliberately minimal: no versions, hosts or error text (the failure reason is logged as `health.database_unreachable`). Point the uptime monitor here.

### `GET /api/orders/[number]/invoice?t=<access token>` (M8)
The tax invoice PDF for the holder of the order's access token (the same `t` the order page uses). `404` for a wrong token, an uninvoiced order or an unknown number (identical); `429` rate limited. Headers: `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, attachment filename `VV-26-27-000001.pdf`.

## Admin (cookie `vv_admin`; every route calls `requireAdmin(req, permission)` — M4, ADR 0012)
Individual accounts with roles `owner | operations | catalog | viewer`. `401` no/expired/revoked session · `403` role lacks the permission (audited) or a cross-origin mutation (`Origin`/`Sec-Fetch-Site` mismatch; browsers only — header-less script clients pass). Sessions are server-side: logout, deactivation, role change and password change revoke them at once. The shared-password session (`ADMIN_PASSWORD`, no email; non-production only, always refused in production) holds only `admin:read`, `enquiries:write`, `wholesale:read`, `fulfilment:read` since M11 P1-T5 (ADR 0022): every other route answers it `403`. Permissions: `orders:write` (owner, operations) · `refunds:write` gateway refunds (owner accounts only) · `enquiries:write` (owner, operations) · `catalog:write` price/flag (owner, catalog) · `inventory:write` tracking/stock (owner, operations, catalog) · `testdata:write` (owner) · `users:manage` accounts/audit (owner, real accounts only) · `admin:read` reads, own sessions, own password (all roles).
| Route | Body | Result |
|---|---|---|
| `POST /api/admin/login` | `{ email?, password }` | `200 { ok, role }` + `vv_admin` cookie (HttpOnly, SameSite=Lax, 8 h; replaces any session the browser held) · `401` one message for every failure (unknown/disabled/locked/wrong; 5 wrong passwords lock 15 min) · `403` cross-origin · `422` · `429` (8 per 15 min per IP) · `503` `SESSION_SECRET` missing. **Without `email`** it is the transition login with the shared `ADMIN_PASSWORD` → `200 { ok }`, legacy owner-level session without `users:manage`; off with `ADMIN_LEGACY_LOGIN=off`. |
| `POST /api/admin/logout` | — | `200 { ok }`; revokes the session server-side, clears the cookie |
| `GET /api/admin/me` | — | `200 { email, name, role, legacy, permissions[] }` |
| `GET /api/admin/users` | — | `200 { users[] }` (no hashes) · `403` non-owner |
| `POST /api/admin/users` | `{ email, name, role, password }` (strict) | `201 { user }` · `409 email_in_use` · `422` weak password/invalid |
| `PATCH /api/admin/users/[id]` | `{ role?, active?, name?, unlock?: true, password? }` (strict, ≥1) | `200 { ok, sessionsRevoked }` · `404` · `409 last_owner` (the last active owner cannot be demoted/deactivated) · `422`. Role/active/password changes end the person's sessions. **All-or-nothing (M12 VA-04):** the password is validated before anything changes and every field is applied in one transaction with its audit rows, so a `4xx`/`5xx` leaves the account exactly as it was. |
| `GET /api/admin/sessions[?all=1]` | — | `200 { sessions[{ id, email, legacy, userAgent, createdAt, lastSeenAt, expiresAt, current }] }`; `all` is honoured for owners only; never tokens |
| `DELETE /api/admin/sessions/[id]` | — | `200 { ok, revoked }` own session, or any (owner); otherwise `404` |
| `POST /api/admin/account/password` | `{ currentPassword, newPassword }` | `200 { ok, sessionsRevoked }` (other sessions end) · `422` (also when the password was changed by someone else after the current one was checked, M12) · `409` shared-password session · `429` |
| `GET /api/admin/audit[?limit≤200&before=<ISO>&action=]` | — | `200 { entries[] }` newest first (owner only; read-only, no write routes) |
| `GET /api/admin/readiness` (M11) | — | `200 { appEnv, generatedAt, overall: "ok"|"action"|"blocker", checks[{ id, area, status, summary, next? }] }` · `401`. Any admin role. Configuration and data checks (payments, scheduled jobs, email/sign-in, shipping rules, seller GSTIN, tax rates, stock tracking, owner accounts, shared-password login, dead letters, orphan captures, flagged payments, stuck/failed refunds). Read-only; reports whether secrets are set, never their values. Same report: `npm run ops:readiness` (exit 2 on a blocker). |
| `GET /api/admin/payments/exceptions` (M11) | — | `200 { exceptions[{ kind: "orphan_capture"|"flagged_attempt"|"pending_refund"|"failed_refund", orderId, orderNumber, paymentId, refundId, amountPaise, reason, since }] }` · `401`. Any admin role; no customer contact data. Orphan captures (customer charged, payment not applied) are refunded by an owner through `POST /api/admin/orders/[id]/refunds` with `paymentId`. |
| `PATCH /api/admin/orders/[id]` | `{ status?, paymentStatus?, reason? (≤500), paymentReference? (3-80) }` (enums; unknown values `422`) | `200 { ok }` (also for an unchanged/empty request) · `401` · `404` · `422 { fields }` reason or reference missing/malformed · `409 { error, code }` invalid transition, admin not allowed (e.g. marking an order paid), stale, payment edit not allowed, no payment record, reference already used. **Every change goes through the order state machine (M2-T6, ADR 0010)**: one transaction, an `OrderEvent` (actor `admin`, reason, payment reference) per change. See below. |
| `PATCH /api/admin/variants/[id]` (price/`inStock` need `catalog:write`, tracking/stock need `inventory:write`; `403` otherwise) | `{ price?: rupees (>0, ≤100000), inStock?: boolean, trackInventory?: boolean (needs reason 3-200), reason?, stockAdjust?: { delta: non-zero integer (±100000), reason 3-200 } }` | `200 { ok, price (paise), inStock (derived when tracked), trackInventory, stockQuantity?, reserved?, available? }` (count fields only when tracked) · `401` · `404` · `422` · `409 { error, code }` `not_tracked` / `negative_stock` / `below_reserved` / `reserved_open`. `inStock` is ignored for tracked variants. Inventory changes are atomic, audited in `InventoryMovement` (actor `admin`), applied before the price. (M3, ADR 0011) |
| `GET /api/admin/variants/low-stock?threshold=5` | — | `200 { threshold, variants: { variantId, sku, product, label, stockQuantity, reserved, available }[] }` tracked variants of active products with `available <= threshold`, lowest first · `401` · `422` bad threshold (0-10000) |
| `PATCH /api/admin/enquiries/[id]` | `{ status: new|in_progress|closed }` | `200 { ok }` · `404` |
| `DELETE /api/admin/test-data` | — | `200 { ok, orders, enquiries, subscribers }`: deletes `SMOKE TEST` / `smoke.` records |

## Admin content (ADR 0026; permission `catalog:write` on every route, every change audited)
Amounts are rupees in requests and paise in responses. Common errors: `401` · `403` · `422 { fields }` · `404` unknown id.

| Route | Body | Response |
|---|---|---|
| `POST /api/admin/products` | `{ name, tagline, description, primaryCategory, categories[], images: { lifestyle, front?, back?, cutout?, gallery?[≤8], video? }, uses[≤8], note|null, featured, variants[1-12] }` | `201 { ok, id, slug }` · `409` barcode in use |
| `PATCH /api/admin/products/[id]` | any product field except `variants`, plus `active` (true restores a deleted product); `images` replaces the whole object | `200 { ok, slug, active }` |
| `DELETE /api/admin/products/[id]` | — | `200 { ok, slug, active: false }`: hidden from the shop, never erased |
| `POST /api/admin/products/[id]/variants` | `{ sku, label, weightGrams, price, mrp, shelfLife, hsCode, image|null }` (`price` ≤ `mrp`) | `201 { ok, id }` · `409` barcode in use or 12 packs reached |
| `PATCH /api/admin/variants/[id]/details` | any of the pack fields above | `200 { ok, id, price, mrp }` · `409` barcode in use · `422` price above MRP |
| `DELETE /api/admin/variants/[id]/details` | — | `200 { ok }` · `409` last pack, or referenced by orders, quotes, price lists or stock records |
| `GET /api/admin/media` | — | `200 { mode: "blob"|"local"|"off", media[{ id, kind, url, name, sizeBytes, width, height, createdAt }] }` newest first |
| `POST /api/admin/media` | multipart `file`: JPG, PNG or WebP up to 4 MB (videos only on the dev/test disk store) | `201 { ok, media }` · `400` no file · `413` · `422` not a photo · `503` no store connected |
| `DELETE /api/admin/media/[id]` | — | `200 { ok }` · `409` still used by a product, pack or the homepage |
| `POST /api/admin/media/upload-url` | the Blob SDK's presigned-upload request, path `media/<uuid>.mp4|webm` | `200` presigned upload (one file, ≤60 MB, 30 min) · `503` |
| `POST /api/admin/media/video` | `{ url, name }` of the video just uploaded | `201 { ok, media }` · `404` · `422` not an MP4/WebM in this store · `503` |
| `PUT /api/admin/hero` | the full `HeroContent` (`src/data/hero.ts`); links must be paths on this site | `200 { ok }` |

`GET /api/media/[name]` serves dev/test disk uploads; always `404` in preview and production.

## Pages with backend reads
`/order/[number]?t=<accessToken>` (404 without the matching token) · `/admin?tab=orders|enquiries|products` · `/checkout` (reads `onlinePaymentsEnabled()`, `site.allowCashOnDelivery`).

## Status vocabularies (Postgres enums since M2-T1, ADR 0005; JSON values are the same strings as before)
- Order `status`: `pending_confirmation | awaiting_payment | confirmed | paid | dispatched | delivered | cancelled`
- `paymentStatus`: `unpaid | paid | failed | refunded` · `paymentMethod`: `cod | razorpay` (`cod` = pay-on-delivery request: stays `unpaid` until externally confirmed)
- Enquiry `status`: `new | in_progress | closed`

## Order state machine (M2-T2, ADR 0006)
Internal module only; no HTTP contract changes yet. `OrderEvent` rows are written by `transitionOrder`. Routes are moved onto it in M2-T5/T6 (admin PATCH will then return `409` for invalid transitions).

## Payment providers (M2-T3, ADR 0007)
Internal modules only; no HTTP contract changes. `Payment` rows are not written by any route yet (M2-T5).

## Mock payment confirm
`POST /api/payments/mock/confirm` (ADR 0008). **Development/test only**: `404` unless the server's resolved `PAYMENT_MODE` is `mock` and `APP_ENV` is `development|test`, and `MOCK_PAYMENT_CONFIRM_KEY` (24+ chars) is set. Not used by the storefront.
- Headers: `x-mock-confirm-key: <MOCK_PAYMENT_CONFIRM_KEY>`. Rate limit 30 per 10 min per IP (checked before the key).
- Body (strict, extra fields -> `422`): `{ orderNumber, token, providerOrderId, providerPaymentId, signature }` where the last three are the mock provider's deterministic identifiers/proof.
- `200 { ok, mock: true, label: "MOCK — no money moved" }` (first confirmation) · `200 { ok, alreadyConfirmed: true, mock, label }` (idempotent repeat) · `400` invalid proof · `401` missing/wrong key · `404` disabled environment/mode, unknown order, wrong token, or an order/attempt not created as mock (request-only, Razorpay, legacy NULL) · `409` cancelled/not payable, amount or currency mismatch, different payment id, stale · `422` · `429`.
- Writes (one transaction): `Payment` unpaid -> paid with `providerPaymentId`, order `awaiting_payment -> paid` / payment `unpaid -> paid` via the state machine, one `OrderEvent` (`system`/`mock-provider`). Nothing else changes; Razorpay columns stay NULL.

## Order payment mode (M2-T4)
`Order.paymentMode`: `request_only` (all pay-on-delivery orders) · `mock` · `razorpay_test` · `razorpay_live` · `NULL` (legacy, unclassified). Set server-side at creation. Not in any response body today; the order page and admin show `MOCK — no money moved` for `mock`.

## Reconciliation (M2-T5, ADR 0009; scheduled in M10-T3, ADR 0018)
`npm run payments:reconcile` (operator, guarded like `db:*`; production needs the explicit confirmation) and the scheduled route below run one cycle for the current Razorpay mode, all through the same conditional code as `/verify` and the webhook (so running it twice, or while a webhook arrives, is safe): (1) **sweep**: awaiting-payment attempts older than 10 minutes that nothing flagged are flagged and asked about once per 10 minutes; (2) flagged attempts: completes captured payments, attaches a gateway order found by receipt after a lost create response, cancels never-created orders only after 30 minutes and a successful empty lookup, clears flags when nothing is settling; orphan captures (below) are never re-applied; (2b) **late captures** (M11 P1-T3): for 24 h after a payment-window expiry, at most every 10 minutes, a capture found on the cancelled order's gateway order is recorded as an orphan capture (`captured_on_cancelled_order`), never applied; (3) **refunds**: pending refunds get their final status, a refund whose response was lost is matched by receipt, a refund with no trace at the gateway after 30 minutes is marked `failed` (balance released). `-- --audit-refunds [--days=14]` also compares the refund ledger with the gateway for recent payments and adopts refunds made in the Razorpay dashboard. Prints counts only.

`GET /api/internal/payments/reconcile` (scheduler GET, `Authorization: Bearer $CRON_SECRET`): `404` unless `CRON_SECRET` is 24+ chars · `401` wrong/missing bearer · `503` payments misconfigured · `200 { ok, mode, checked, paid, attached, cancelled, pending, cleared, skipped, errors, swept, lateCaptures, refunds: { checked, updated, adopted, failed, errors } }` (counts only; in a non-Razorpay mode every count is 0). Scheduled by `vercel.json` every 15 minutes (M11 P3-T5; plan check in `RELEASE.md` A7); safe to call every 5-10 minutes.

## Razorpay webhook (M10-T1/T2/T5, ADR 0018)
`POST /api/payments/razorpay/webhook` (gateway to server; no cookies, no CORS, no rate limit: the signature is the authentication). Raw JSON body from Razorpay, headers `X-Razorpay-Signature` (lowercase hex HMAC-SHA256 of the **raw body** with `RAZORPAY_WEBHOOK_SECRET`, not the API key secret) and `X-Razorpay-Event-Id`.
- `503` Razorpay mode or `RAZORPAY_WEBHOOK_SECRET` not configured (nothing is processed; the gateway retries) · `413` body over 256 KB · `400` bad or missing signature, missing event id, malformed body (**nothing is parsed, looked up or written before the signature verifies**) · `500` processing failed (a database error; the event is stored as `failed` and the gateway retries; the redelivery is processed again) · `200 { ok: true, result: "processed" | "ignored" | "duplicate", outcome? }`.
- **Dedupe:** one `WebhookEvent` row per gateway event id (`provider + eventId` unique; no payload stored: `event`, `status`, `outcome` code, attempts, timestamps). A redelivery of a processed/ignored event is `200 duplicate` and changes nothing; concurrent deliveries of one event apply it once.
- **Handled events:** `payment.captured` and `order.paid` (a captured payment) -> the same code as checkout verification: order `awaiting_payment -> paid` with the payment, once, actor `gateway`; `payment.failed` -> attempt `failed` while the order stays `awaiting_payment` (the customer may retry); `refund.created|processed|failed` -> the refund ledger (below). Everything else (`payment.authorized`, ...) is acknowledged as `ignored/unsupported_event`.
- **Outcomes** (stored, logged, returned): `paid`, `already_paid`, `payment_failed`, `failed_ignored` (a failure that arrives after success or for a non-payable order never undoes it), `refund_recorded`, `refund_unchanged`, `pending` (not captured), `unknown_order` / `unknown_payment` (acknowledged, not retried: reconciliation is the backstop), `mode_mismatch` (an order created under the other mode is never touched), `legacy_unclassified` (order with no recorded mode is never paid automatically), `ledger_mismatch`, `orphan_recorded`, `conflict`.
- **Amount, currency and order checks:** a captured payment is applied only when the gateway order matches our attempt, the amount equals the attempt and the order total, and the currency is `INR`. Otherwise the order is **not** marked paid and the captured money is recorded as an **orphan capture**: a `Payment` row (`status unpaid`, `needsReconciliation`, `reconcileReason` = `amount_mismatch` | `captured_on_cancelled_order` | `captured_on_non_payable_order` | `duplicate_capture`, the captured amount, unique by gateway payment id so a redelivery is a no-op) that an owner can refund. Out-of-order events are safe: every write is conditional on the current state.
- Logging: one structured line per event (`webhook.handled` with event name and outcome), `webhook.invalid_signature`, `webhook.orphan_capture`; never the payload or signature.

## Admin refunds (M10-T4, ADR 0018)
| Route | Request | Response |
|---|---|---|
| `GET /api/admin/orders/[id]/refunds` | — (any signed-in admin role) | `200 { refunds[{ id, paymentId, amountPaise, status: pending\|processed\|failed, source: admin\|gateway, failureCode, createdAt }], payments[{ paymentId, amountPaise, refundedPaise, refundablePaise, status }] }` · `401` · `404` |
| `POST /api/admin/orders/[id]/refunds` | `{ amountPaise? (whole paise > 0; omitted = the whole refundable balance), reason (3-500), requestKey (8-64 of A-Z a-z 0-9 . _ : -), paymentId? }` (strict) | `201 { ok, replayed: false, refund }` · `200 { ok, replayed: true, refund }` (same `requestKey`: the same refund, no second gateway call) · `401` · `403` (**owner accounts only**: permission `refunds:write`; the shared-password session never has it) · `404` · `409 { code }` `not_refundable` (no captured online payment: unpaid, pay-on-delivery, other mode, already fully refunded) / `exceeds_refundable` (+ `remainingPaise`) / `fully_refunded` / `key_reused` (same key, different amount) · `422` · `502 { error, code, refund }` `gateway_rejected` (nothing refunded, row `failed`, balance released) or `gateway_unknown` (row stays `pending`, balance held, **do not retry with a new key**: it is resolved by reconciliation or the webhook) · `503` online refunds not available in this environment |
- **Ledger:** `Refund` rows in integer paise. `pending` + `processed` rows count against the payment's refundable balance, `failed` rows release it; the balance is checked under a row lock on the payment, so parallel requests can never refund more than was captured. The row is committed **before** the gateway is called and its id is sent as the Razorpay `receipt`; that is how a lost response is matched later. A refund made in the Razorpay dashboard arrives as `refund.*` webhook (or the audit) and is adopted as a `source: gateway` row.
- **Status:** partial refunds leave the payment and order `paid`. When processed refunds add up to the whole payment, the payment becomes `refunded` and the order's payment status follows through the state machine (actor `gateway`; the order status is unchanged: cancelling and refunding are separate decisions). An orphan capture refunded in full becomes `refunded` on its own payment row only.
- **Audit:** a new refund commits `order.refund.requested` (refund id, payment id, amount) in the same transaction as its ledger row, before the gateway is called; if that audit row cannot be written nothing is reserved or refunded (`500`, M11 P1-T4, ADR 0021). Every attempt then also writes `order.refund` with its outcome, best-effort (ids and codes only, never the reason text). The manual `paymentStatus: "refunded"` bookkeeping on `PATCH /api/admin/orders/[id]` is for request-only (pay-on-delivery) payments only and is refused for gateway payments (ADR 0019), so it can no longer mark a captured payment refunded or block a real refund.
- Not built: credit notes (an invoiced order refunded in money keeps its tax invoice; the accountant decides), refund UI, customer-initiated refunds, refund notification emails.

## Admin order and payment changes (M2-T6, ADR 0010)
- **Status:** only graph transitions (`pending_confirmation → confirmed|cancelled`, `confirmed|paid → dispatched|cancelled`, `dispatched → delivered|cancelled`, `awaiting_payment → cancelled`). Admins can never set `paid`, `awaiting_payment` or leave `delivered`/`cancelled`. A plain status change records the reason "Status changed from the admin dashboard" unless `reason` is given; cancelling an order whose payment is `paid` requires an explicit `reason` (`422`).
- **Offline payments (M11 P1-T2, ADR 0024):** any `paymentStatus` change needs the **`payments:record`** permission (owner accounts only for now; `orders:write` is not enough; never the shared-password session): `403` otherwise, audited `access.denied`. It also needs `offline: { amountPaise, method }` where `amountPaise` equals the payment amount exactly (no partial collections/returns) and `method` is `cash | upi | bank_transfer | cheque | card_on_delivery`: `422 { fields: { offline } }` (`offline_details_required`, `amount_mismatch`) otherwise. A recorded collection stores `manualMethod`, `manualRecordedBy`, `manualRecordedAt` with the reference, and a database trigger forbids changing or clearing them afterwards.
- **Manual payment confirmation** (`{ paymentStatus: "paid", reason, paymentReference, offline }`): only for request-only (pay-on-delivery) orders with a request-only payment record, payment-only (no simultaneous status change), `unpaid → paid`. Stores the reference on the `Payment` (`manualReference`, unique: one external payment cannot confirm two orders) and on the event. Never for Razorpay, mock or legacy (mode NULL) orders, and never on cancelled orders.
- **Refund bookkeeping** (`{ paymentStatus: "refunded", reason, offline }`): `paid → refunded` records that money collected outside any gateway was returned outside it. **Only for request-only orders with a request-only payment record** (since M11 P1-T1, ADR 0019); a Razorpay (test or live), mock or legacy payment is refused with `409 payment_edit_not_allowed` and nothing changes. Gateway refunds use `POST /api/admin/orders/[id]/refunds` (owner accounts, below); a refund made in the Razorpay dashboard is recorded from the gateway (refund webhook or `--audit-refunds`). `refunded` is terminal.
- All other payment edits are refused (`409 payment_edit_not_allowed`). Orders with no payment record, and legacy orders, need operator reconciliation.
- The admin dashboard dropdown (status only) is unchanged; a rejected move shows the existing "Error" and reverts. There is no admin UI yet for entering a payment reference (needs a UI approval); the endpoint is API-only.

## Inventory and expiry (M3, ADR 0011)
- Tracking is per variant (`trackInventory`, default off = legacy manual `inStock`). Tracked: available = `stockQuantity - reserved`; order creation reserves, cancel/expiry before dispatch releases, dispatch consumes stock. All through `InventoryMovement` (append-only; SUM = counters); DB CHECKs forbid negative stock and over-reservation.
- `GET /api/internal/orders/expire` (Vercel Cron GET, `Authorization: Bearer $CRON_SECRET`): `404` unless `CRON_SECRET` is 24+ chars · `401` wrong/missing bearer · `503` payments misconfigured · `200 { ok, checked, expired, paid, pending, skipped, errors, keysDeleted, quotesExpired }` (counts only). Cancels unpaid **or failed** online orders older than `PAYMENT_WINDOW_MINUTES` (default 60, min 15) after asking the gateway (captured -> marked paid; authorized -> left; unreadable -> skipped), releasing their stock; a failed order whose last failure is under 15 minutes old is left for a retry (`pending`). Orphan-capture rows are never touched (ADR 0020). Never touches pay-on-delivery orders. Also deletes idempotency keys past 24 h and marks wholesale quotes past their validity `expired` (`quotesExpired`).

## Admin audit (M4, ADR 0012)
Every admin login, logout, mutation (success or rejected) and denial writes an `AuditLog` row: `action` (`login.success|failure|locked`, `logout`, `order.update`, `order.refund`, `enquiry.update`, `variant.update`, `testdata.delete`, `user.create|update|password_reset`, `order.refund.requested`, `session.revoke`, `password.change`, `access.denied`, `request.cross_origin`, `owner.bootstrap`, `owner.recover` (was `owner.password_reset` before M11 P1-T5)), `outcome` (`success|rejected|denied|failed`), actor (account id, email or `legacy`/`anonymous`, role), target and a small `details` JSON of ids/field names (never passwords, tokens, reasons or customer data). **Critical actions fail closed (M11 P1-T4, ADR 0021):** the success rows of `order.update` (a real change; a no-op is recorded best-effort), `order.refund.requested`, `user.create`, `user.update`, `user.password_reset` (an owner resetting another account), `owner.recover` (`admin:bootstrap --reset`) and `password.change` are written inside the change's transaction; if the audit insert fails the change rolls back and the route answers `500`. A combined `PATCH /api/admin/users/[id]` with fields and `password` writes one `user.update` and one `user.password_reset` row. Rejections, denials, logins and every other action stay best-effort (a failed write is logged and never fails the request). `OrderEvent.actorId` and inventory ledger `actorId` now hold the account id (`legacy` for the shared password; older rows say `admin`).

## Customer accounts (M5, ADR 0013) — `/api/account/*`
Sign-in is an emailed one-time code (no password). Delivery: the mock (development/test) or SMTP (`CUSTOMER_OTP_MODE=email`, M11 P3-T1, ADR 0023): **`POST otp/request` answers `503` whenever no sender is configured**. Cookie `vv_customer` (HttpOnly, SameSite=Lax, 30 days absolute / 14 idle, server-side, revocable). Every route except `otp/*` and `logout` needs a session (`401`); mutations are same-origin checked (`403`); the customer is always the session's, never a request field. Request bodies are strict (unknown fields `422`). Another customer's id/number is `404`, identical to a missing one.
| Route | Body / query | Result |
|---|---|---|
| `POST /api/account/otp/request` | `{ email }` | `202 { ok, message }` for any address (no enumeration) · `422` · `429` per-IP, resend cooldown 30 s (`Retry-After`) or 5 codes/hour/address · `503` no sender, or the email could not be sent (`Retry-After: 60`; the undelivered code is discarded and does not count against the limits) / `SESSION_SECRET` missing |
| `POST /api/account/otp/verify` | `{ email, code (6 digits), acceptTerms?, marketing? }` | `200 { ok, created }` + cookie · `401` one generic message (wrong/expired/used/exhausted: 5 guesses per code) · `409 { code: "terms_required" }` first sign-in without `acceptTerms` (the code stays usable) · `422` · `429` |
| `POST /api/account/logout` | `{ everywhere?: true }` | `200 { ok }`, session(s) revoked, cookie cleared |
| `GET /api/account/me` · `PATCH` | `{ name?, phone? }` (nullable, strict; email is read-only) | `{ customer: { id, email, name, phone, marketingConsent, createdAt, lastLoginAt, consents[] } }` |
| `POST /api/account/consent` | `{ marketing: boolean }` | `200 { ok, marketing, changed }`; each change appended to the consent history |
| `GET/POST /api/account/addresses` · `PATCH/DELETE …/[id]` | address (name, phone, line1, line2?, city, state, pincode, label?, isDefault?) | `{ addresses[] }` · `201 { address }` · `409 limit_reached` (10) · first address is the default; one default always · `404` for another customer's id |
| `GET /api/account/orders?limit≤50&cursor=` | — | `{ orders[{ number, createdAt, status, paymentMethod, paymentStatus, total, itemCount }], nextCursor }` newest first · `422` bad cursor/limit |
| `GET /api/account/orders/[number]` | — | `{ order: { number, createdAt, status, paymentMethod, paymentStatus, isMockPayment, subtotal, deliveryFee, total, shipping, notes, items[], history[{ from, to, paymentStatus, at }], shipments[{ courier, awb, trackingUrl, status, events[{ status, at }] }], invoice: { number, issuedAt } \| null } }`; never the access token, gateway ids, actor ids or reasons · `404` |
| `POST /api/account/claim` | `{ mode: "email" }` or `{ orderNumber, token }` | `200 { ok, claimed }`: links unclaimed guest orders placed with the verified email, or one order proven by its guest token; never re-links an order · `404` wrong token / not found / someone else's · `429` |
| `GET /api/account/export` | — | JSON download (profile, addresses, consents, orders incl. guest orders under the same email, enquiries, newsletter); no secrets; `429` 5/hour |
| `DELETE /api/account` | `{ confirm: "DELETE" }` | `200 { ok, ordersAnonymised }` + cookie cleared · `403 reauth_required` (sign-in older than 10 min) · `409 open_orders { openOrders }` or `409 business_account` (live business account: staff must close it first) · `422`. Orders/enquiries anonymised, account data deleted. |
Claims, consent changes, exports and deletions are audited (`customer.*`, actor `customer:<id>`).

## Wholesale (M6, ADR 0014)
All money is integer **paise**. A *buyer* is a signed-in customer (M5) with an APPROVED business account. Quantities per line up to 100,000 (retail stays at 50).

### Customer side — `/api/business/*`
`apply` and `account` need only a customer session; everything else is behind `requireBusiness`: `401` no session · `403 { code: "business_account_required" }` (no account) · `403 { code: "business_account_not_active", status }` (pending/rejected/suspended/closed). Mutations are same-origin checked. Account, price list and quote come from the session, never the request; another account's quote number is `404`. Bodies are strict (unknown fields `422`).
| Route | Body | Result |
|---|---|---|
| `POST /api/business/apply` | `{ companyName, gstin, contactName, phone, interest?, message? }` | `201 { account: { status: "pending", companyName, gstin } }` · `409 already_applied` / `gstin_in_use` · `422` bad GSTIN (format + check character) · `429`. A rejected applicant may re-apply. |
| `GET /api/business/account` | — | `{ account: { status, companyName, gstin, contactName, phone, paymentTerms, creditLimit?, approvedAt, createdAt } }` (no staff note) · `404` |
| `GET /api/business/price-list` | — | `{ paymentTerms, items: [{ variantId, sku, product, label, retailPrice, moq, casePack, tiers: [{ minQty, unitPrice }] }] }`: only THIS account's active list |
| `POST /api/business/cart/validate` | `{ items: [{ variantId, quantity }] }` | `{ lines: [{ variantId, quantity, available, unitPrice, lineTotal, priceSource: "list"\|"retail", moq, casePack, problem }], subtotal }` |
| `POST /api/business/orders` | customer/delivery fields + `items` (no `paymentMethod`, no prices) · optional `Idempotency-Key` | `201 { order: { number, token, total } }`; prices from the buyer's tiers (else retail), MOQ/case pack enforced, stock held, credit limit for credit terms; offline payment (request-only), `Order.businessAccountId` set · `422` MOQ/case pack (names the item), more than 100,000 of one item, or a total too large · `409` stock/credit limit/unavailable · `403 business_account_not_active`, also when the account is suspended/closed while the order is being placed (status, terms, credit limit and price list are re-read under a row lock inside the order transaction, M12 VA-03) · `429` |
| `GET/POST /api/business/quotes` | `{ items: [{ variantId, quantity }], note? }` | list · `201 { quote }` (status `requested`, no prices) · `422` (MOQ etc., `fields`) |
| `GET /api/business/quotes/[number]` · `DELETE` | — | `{ quote: { number, status, requestNote, buyerNote, validUntil, orderNumber, items[], subtotal?, deliveryFee?, total? } }` (prices only once quoted) · `DELETE` withdraws before acceptance · `409 invalid_transition` |
| `POST /api/business/quotes/[number]/accept` | customer/delivery fields (strict) | `201 { order: { number, token, total } }` at exactly the quoted prices and delivery fee; one transaction with the quote's move to `accepted` · `409` `quote_expired` / `invalid_transition` / stock / credit limit (quote stays `quoted`) |
| `POST /api/business/quotes/[number]/decline` | — | `200 { ok }` · `409` |
Quote statuses: `requested -> quoted (re-quotable) -> accepted \| declined \| expired \| cancelled`; `requested -> rejected \| cancelled`. Retail endpoints are unchanged and carry no wholesale data.

### Admin side (permissions: `wholesale:read` owner/operations/catalog · `wholesale:write` owner/operations · `pricing:write` owner/catalog; every mutation audited)
| Route | Body | Result |
|---|---|---|
| `GET /api/admin/wholesale/accounts[?status=&limit=]` · `GET …/[id]` | — | accounts (incl. staff note, `linkedToCustomer`) · detail with order/quote counts |
| `PATCH /api/admin/wholesale/accounts/[id]` | `{ status?, priceListId?, paymentTerms?, creditLimit? (paise), adminNote? }` (strict, ≥1) | `200 { ok, account }` · `409 invalid_transition`/`stale_state` (graph: pending→approved/rejected/closed, approved↔suspended, suspended→closed, rejected→approved, closed terminal) · `422` credit terms need a limit, unknown/inactive price list · closing cancels open quotes |
| `POST /api/admin/enquiries/[id]/convert` | `{ companyName, gstin, approve?, priceListId?, paymentTerms?, creditLimit? }` | `201 { ok, accountId, status }` · `409 account_exists`/`gstin_in_use`/`not_a_business_enquiry` · `422` · the enquirer is linked when they sign in with that email |
| `GET/POST /api/admin/price-lists` · `GET/PATCH/DELETE …/[id]` | `{ name, description? }` · `{ name?, description?, active? }` | `409 name_in_use`; `DELETE` only when no account uses it (`409 in_use`) |
| `PUT /api/admin/price-lists/[id]/items` | `{ variantId, tiers: [{ minQty, unitPrice }] }` replaces all tiers of that variant (`[]` removes) | `422` duplicate `minQty`, price rising with quantity, above MRP, non-positive |
| `PUT /api/admin/variants/[id]/wholesale` | `{ moq, casePack }` (1/1 = none) | `200 { ok, moq, casePack }` |
| `GET /api/admin/quotes[?status=]` · `GET …/[id]` | — | queue · full quote with events |
| `PATCH /api/admin/quotes/[id]` | `{ action: "quote", items: [{ variantId, unitPrice }], deliveryFee?, validDays? (1-30, default 7), buyerNote? }` or `{ action: "reject" \| "cancel" }` | prices every requested line once (positive, ≤ MRP) · `409 invalid_transition` · `422` (also a quote total too large for the money columns, M12) |

## GST, invoices, shipping, shipments, notifications (M7, ADR 0015)
Amounts are integer paise; prices are GST-inclusive. Permissions: `fulfilment:read` and `fulfilment:write` (owner, operations), `tax:write` (owner only). Every mutation is audited (ids and field names only).
| Route | Body / query | Result |
|---|---|---|
| `GET /api/shipping/quote?pincode=&subtotal=` (public, rate limited) | `pincode` 6 digits, `subtotal` paise (default 0) | `200 { serviceable, fee, freeAboveSubtotal, ruleBased }`: exactly what `POST /api/orders` would apply (`ruleBased` false = no shipping rules exist, the site default fee applies and delivery is "to be confirmed") · `422` · `429` |
| `GET/POST /api/admin/tax-rates` | `{ code: HSN (4/6/8 digits) \| "DELIVERY", rateBp (0-5000), effectiveFrom: "YYYY-MM-DD", note? }` | list · `201` · `409 rate_exists` (append-only per code and date) · `422`; POST needs `tax:write` |
| `GET/POST /api/admin/shipping-rules` · `PATCH/DELETE …/[id]` | `{ name, pincodePrefix (0-6 digits), serviceable?, fee?, freeAboveSubtotal?, active? }` (PATCH: only what is sent) | `{ rules[], legacyMode }` · `409 prefix_in_use` · `422`. No active rule = legacy (everywhere, site fee); any active rule = a pincode needs a matching rule (longest prefix; empty prefix = catch-all) |
| `POST /api/admin/orders/[id]/invoice` | — | `201 { invoice: { id, number, issuedAt, total, supplyType } }` · `200` repeat (idempotent) · `409 { code, detail[] }` `seller_not_configured` / `tax_not_configured` (lists HSN codes) / `order_not_invoiceable` · `404` |
| `GET /api/admin/invoices[?fy=2026-27&limit=]` · `GET …/[id][?format=json]` | — | list with totals · the PDF (default, identical every time) or the frozen payload |
| `GET /api/account/orders/[number]/invoice` | — | the customer's own invoice as a PDF attachment · `404` for someone else's, uninvoiced or unknown (identical) · `401` |
| `GET/POST /api/admin/orders/[id]/shipments` | `{ courier, awb (4-40 letters/digits/dashes), trackingUrl? (https) }` | `201 { shipmentId }` for confirmed/paid/dispatched orders · `409 order_not_shippable` / `awb_in_use` · does not change the order status |
| `PATCH /api/admin/shipments/[id]` | `{ status, note? }` | graph: created -> picked_up/in_transit/failed; picked_up -> in_transit/failed/returned; in_transit -> out_for_delivery/delivered/failed/returned; out_for_delivery -> delivered/failed/in_transit; failed -> in_transit/returned · `409 invalid_transition` |
| `GET /api/admin/outbox[?status=]` · `POST …/[id]/retry` | — | the notification queue (templates and ids only, never recipients or content) · puts a failed/dead message back |
| `GET /api/internal/outbox/process` | `Authorization: Bearer $CRON_SECRET` | `404` unless CRON_SECRET is 24+ chars · `401` wrong bearer · `200 { ok, claimed, sent, retried, dead, skipped }`. Sends nothing unless `NOTIFY_MODE` allows a provider (never in production yet). |
State machine: cancelling an order that has an invoice is refused (`409 invoice_issued`; a credit note would be needed). Order status moves queue the matching notification (`order_confirmed`, `order_paid`, `order_dispatched`, `order_delivered`, `order_cancelled`) when notifications are on.

## M12 audit changes (2026-11-22)
- **Financial configuration is audited fail-closed** (VA-05, extends ADR 0021): a successful `POST /api/admin/tax-rates`, shipping-rule create/update/delete, price-list create/update/delete/tiers, `PATCH /api/admin/wholesale/accounts/[id]`, `POST /api/admin/enquiries/[id]/convert`, a price change through `PATCH /api/admin/variants/[id]` (new audit action `variant.price` with `from`/`to` paise) and `PUT /api/admin/variants/[id]/wholesale` commit only together with their audit row; if it cannot be written the change rolls back and the request fails with `500`. Response shapes are unchanged.
- **Export and erasure** (`GET /api/account/export`, `DELETE /api/account`) cover the account's own orders and unclaimed guest orders under its verified email only; an order linked to another account is never exported, anonymised or counted as open (VA-01).
- **Sign-in codes** (`POST /api/account/otp/request`): limits are decided under a per-address lock, so parallel requests issue at most one code (VA-06). Responses unchanged.
- **Rate-limit key** is the client address as seen by trusted proxies (`TRUSTED_PROXY_HOPS`, default 1; on Vercel the address Vercel sets), VA-08.
- **Invoice PDF** text: Indian scripts are transliterated to Latin and typographic punctuation is kept (VA-07); the invoice payload is unchanged.
