# ADR 0026: Admin content management (products, media, homepage hero)

Status: accepted (2026-12-21). Requested by the owner: photos, videos, hero, product details, add and delete from the admin.

## Decisions
1. **Permission.** Everything here needs the existing `catalog:write` (owner, catalog). No new role; the shared-password session cannot edit.
2. **Products.** Staff add and edit products and packs (`src/lib/content/products.ts`). Whatever sets or removes a retail price is a critical audit
   action in the same transaction (`product.create`, `variant.create`, `variant.details`, `variant.delete`). A selling price above the MRP is refused.
   Stock still changes only through the ledger.
3. **Delete means hide.** Orders, quotes and the stock ledger reference packs, so `DELETE` sets `active = false` and the product can be restored. A
   pack can be removed only while nothing references it (foreign keys decide), and never the last one.
4. **The seed yields to staff.** `Product.adminEditedAt` is set by the first content edit; `db:seed` skips those products.
5. **Media.** Files live in a public Vercel Blob store; the database keeps a `MediaAsset` row. Only three URL sources are ever stored: `/images/...`,
   this project's own store host, and the dev/test disk store. The host is derived from the store's environment variables in one place
   (`config/media-host.mjs`) that also feeds the CSP and the image optimiser. Without a store, uploads answer 503 and nothing else changes.
   - Photos go through our server: decoded and re-encoded to WebP (max 2400 px), which proves the type and drops GPS metadata. SVG is refused.
   - Videos exceed the 4.5 MB function limit, so the browser sends them to the store with a presigned URL limited to one path, two types, 60 MB and
     30 minutes; the server then checks the stored file before listing it.
   - `@vercel/blob` 3.0.0: 2.9.0 pulls in a `zod` with a high-severity advisory.
6. **Hero.** One validated JSON document (`SiteContent`, key `hero`). The approved design is the default in `src/data/hero.ts`; layout and animation
   stay in code. Unusable stored content falls back to the default. Links must stay on this site.
7. **JSON-LD is escaped** on the product page now that its text is editable.

## Consequences
- The migration must be applied before the code is deployed (`Product` gains a column every product query reads).
- After connecting or changing the Blob store, redeploy: the CSP and image hosts are fixed at build time.
- An upload abandoned between storing and confirming leaves an unlisted file in the store.
