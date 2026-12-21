import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAuditTx, type AuditActor } from "@/lib/auth/audit";
import { slugify, type ProductCreate, type ProductPatch, type VariantCreate, type VariantPatch } from "./schemas";

/**
 * Catalogue editing for staff (ADR 0026). Prices are retail money, so everything that sets one is audited in the same
 * transaction (ADR 0021). Stock counters are never touched here (ADR 0011). A product is never erased: past orders,
 * quotes and the stock ledger point at its packs, so "delete" hides it and it can be restored.
 */
type Result<T> = { ok: true; value: T } | { ok: false; status: number; code: string; message: string; fields?: Record<string, string> };
const no = (status: number, code: string, message: string, fields?: Record<string, string>) => ({ ok: false as const, status, code, message, fields });

const paise = (rupees: number) => Math.round(rupees * 100);
const prismaCode = (e: unknown) => (e instanceof Prisma.PrismaClientKnownRequestError ? e.code : null);
const barcodeTaken = no(409, "sku_taken", "Another pack already uses this barcode.", { sku: "Another pack already uses this barcode." });

const variantRow = (v: VariantCreate) => ({ sku: v.sku, label: v.label, weightGrams: v.weightGrams, price: paise(v.price), mrp: paise(v.mrp), shelfLife: v.shelfLife, hsCode: v.hsCode, image: v.image });

function productRow(p: ProductPatch) {
  const { categories, images, uses, note, ...rest } = p;
  return {
    ...rest,
    ...(categories && { categories: JSON.stringify([...new Set(categories)]) }),
    ...(images && { images: JSON.stringify(images) }),
    ...(uses && { uses: JSON.stringify(uses) }),
    ...(note !== undefined && { note: note || null }),
  };
}

async function freeSlug(tx: Prisma.TransactionClient, name: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set((await tx.product.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((p) => p.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

export async function createProduct(input: ProductCreate, admin: AuditActor): Promise<Result<{ id: string; slug: string }>> {
  const { variants, ...p } = input;
  if (new Set(variants.map((v) => v.sku)).size !== variants.length) return no(422, "sku_repeated", "Each pack needs its own barcode.");
  try {
    const value = await db.$transaction(async (tx) => {
      const last = await tx.product.aggregate({ _max: { sortOrder: true } });
      const row = await tx.product.create({
        data: {
          name: p.name,
          tagline: p.tagline,
          description: p.description,
          primaryCategory: p.primaryCategory,
          categories: JSON.stringify([...new Set([p.primaryCategory, ...p.categories])]),
          images: JSON.stringify(p.images),
          uses: JSON.stringify(p.uses),
          note: p.note || null,
          featured: p.featured,
          slug: await freeSlug(tx, p.name),
          sortOrder: (last._max.sortOrder ?? -1) + 1,
          adminEditedAt: new Date(),
          variants: { create: variants.map((v, sortOrder) => ({ ...variantRow(v), sortOrder })) },
        },
        select: { id: true, slug: true },
      });
      await writeAuditTx(tx, { action: "product.create", outcome: "success", admin, targetType: "product", targetId: row.id, details: { slug: row.slug, packs: variants.map((v) => ({ sku: v.sku, price: paise(v.price), mrp: paise(v.mrp) })) } });
      return row;
    });
    return { ok: true, value };
  } catch (e) {
    if (prismaCode(e) === "P2002") return no(409, "taken", "Another product already uses this name or one of these barcodes.");
    throw e;
  }
}

export async function updateProduct(id: string, patch: ProductPatch): Promise<Result<{ slug: string; active: boolean }>> {
  return db.$transaction(async (tx) => {
    const cur = (await tx.$queryRaw<{ primaryCategory: string; categories: string }[]>`SELECT "primaryCategory", "categories" FROM "Product" WHERE "id" = ${id} FOR UPDATE`)[0];
    if (!cur) return no(404, "not_found", "Product not found");
    const data = productRow(patch);
    // the main category always stays in the list the shop filters by
    if (patch.primaryCategory || patch.categories) data.categories = JSON.stringify([...new Set([patch.primaryCategory ?? cur.primaryCategory, ...(patch.categories ?? (JSON.parse(cur.categories) as string[]))])]);
    const onlyVisibility = Object.keys(patch).every((k) => k === "active");
    const row = await tx.product.update({ where: { id }, data: { ...data, ...(!onlyVisibility && { adminEditedAt: new Date() }) }, select: { slug: true, active: true } });
    return { ok: true as const, value: row };
  });
}

export async function addVariant(productId: string, input: VariantCreate, admin: AuditActor): Promise<Result<{ id: string }>> {
  try {
    return await db.$transaction(async (tx) => {
      if (!(await tx.product.updateMany({ where: { id: productId }, data: { adminEditedAt: new Date() } })).count) return no(404, "not_found", "Product not found");
      const last = await tx.variant.aggregate({ where: { productId }, _max: { sortOrder: true }, _count: true });
      if (last._count >= 12) return no(409, "too_many", "A product can have up to 12 pack sizes.");
      const row = await tx.variant.create({ data: { ...variantRow(input), productId, sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true, price: true, mrp: true } });
      await writeAuditTx(tx, { action: "variant.create", outcome: "success", admin, targetType: "variant", targetId: row.id, details: { productId, sku: input.sku, price: row.price, mrp: row.mrp } });
      return { ok: true as const, value: { id: row.id } };
    });
  } catch (e) {
    if (prismaCode(e) === "P2002") return barcodeTaken;
    throw e;
  }
}

export async function updateVariantDetails(id: string, patch: VariantPatch, admin: AuditActor): Promise<Result<{ id: string; price: number; mrp: number }>> {
  try {
    return await db.$transaction(async (tx) => {
      const cur = (await tx.$queryRaw<{ productId: string; price: number; mrp: number }[]>`SELECT "productId", "price", "mrp" FROM "Variant" WHERE "id" = ${id} FOR UPDATE`)[0];
      if (!cur) return no(404, "not_found", "Pack not found");
      const price = patch.price === undefined ? cur.price : paise(patch.price);
      const mrp = patch.mrp === undefined ? cur.mrp : paise(patch.mrp);
      if ((patch.price !== undefined || patch.mrp !== undefined) && price > mrp) return no(422, "above_mrp", "The selling price cannot be above the MRP", { price: "The selling price cannot be above the MRP" });
      const { price: _p, mrp: _m, ...rest } = patch;
      await tx.variant.update({ where: { id }, data: { ...rest, price, mrp } });
      await tx.product.update({ where: { id: cur.productId }, data: { adminEditedAt: new Date() } });
      await writeAuditTx(tx, { action: "variant.details", outcome: "success", admin, targetType: "variant", targetId: id, details: { fields: Object.keys(patch), price: { from: cur.price, to: price }, mrp: { from: cur.mrp, to: mrp } } });
      return { ok: true as const, value: { id, price, mrp } };
    });
  } catch (e) {
    if (prismaCode(e) === "P2002") return barcodeTaken;
    throw e;
  }
}

export async function removeVariant(id: string, admin: AuditActor): Promise<Result<null>> {
  try {
    return await db.$transaction(async (tx) => {
      const v = await tx.variant.findUnique({ where: { id }, select: { productId: true, sku: true } });
      if (!v) return no(404, "not_found", "Pack not found");
      // locks the product, so two people cannot remove the last two packs at the same time
      await tx.product.update({ where: { id: v.productId }, data: { adminEditedAt: new Date() } });
      if ((await tx.variant.count({ where: { productId: v.productId } })) <= 1) return no(409, "last_pack", "A product needs at least one pack size. Delete the product instead.");
      await tx.variant.delete({ where: { id } }); // refused by the foreign keys once ordered, quoted, priced or stock-tracked
      await writeAuditTx(tx, { action: "variant.delete", outcome: "success", admin, targetType: "variant", targetId: id, details: { productId: v.productId, sku: v.sku } });
      return { ok: true as const, value: null };
    });
  } catch (e) {
    if (prismaCode(e) === "P2003") return no(409, "in_use", "This pack appears in orders, quotes, price lists or stock records, so it cannot be deleted. Mark it out of stock instead.");
    if (prismaCode(e) === "P2025") return no(404, "not_found", "Pack not found");
    throw e;
  }
}
