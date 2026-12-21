/*
  Admin content management (ADR 0026): product editing, media library and editable homepage hero.

  - "Product"."adminEditedAt": set on the first content change made in the admin; the catalogue seed skips such products.
  - "MediaAsset": one row per uploaded photo or video.
  - "SiteContent": one JSON document per editable page section; no row means the built-in default.
  Purely additive: existing rows get NULL and nothing reads the new tables until staff use them.
  Rollback: DROP TABLE "MediaAsset"; DROP TABLE "SiteContent"; ALTER TABLE "Product" DROP COLUMN "adminEditedAt";
*/

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "adminEditedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteContent" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteContent_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_url_key" ON "MediaAsset"("url");

-- CreateIndex
CREATE INDEX "MediaAsset_createdAt_idx" ON "MediaAsset"("createdAt");


ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_kind_check" CHECK ("kind" IN ('image', 'video'));
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_size_check" CHECK ("sizeBytes" > 0);
