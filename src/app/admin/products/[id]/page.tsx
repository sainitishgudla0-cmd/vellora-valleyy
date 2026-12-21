import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorPage } from "@/components/admin/content/EditorPage";
import { ProductForm } from "@/components/admin/content/ProductForm";
import { toView } from "@/lib/catalog";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Edit product", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <EditorPage
      title="Edit product"
      load={async (mode) => {
        const row = await db.product.findUnique({ where: { id }, include: { variants: true } });
        if (!row) notFound();
        const p = toView(row);
        const packs = p.variants.map((v) => ({ id: v.id, sku: v.sku, label: v.label, weightGrams: String(v.weightGrams), price: String(v.price / 100), mrp: String(v.mrp / 100), shelfLife: v.shelfLife, hsCode: v.hsCode, image: v.image }));
        const initial = { name: p.name, tagline: p.tagline, description: p.description, primaryCategory: p.primaryCategory, categories: p.categories, images: p.images, uses: p.uses, note: p.note ?? "", featured: p.featured };
        return <ProductForm key={id} id={id} slug={p.slug} active={row.active} initial={initial} packs={packs} mode={mode} />;
      }}
    />
  );
}
