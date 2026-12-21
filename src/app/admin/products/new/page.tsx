import type { Metadata } from "next";
import { EditorPage } from "@/components/admin/content/EditorPage";
import { ProductForm } from "@/components/admin/content/ProductForm";

export const metadata: Metadata = { title: "Add product", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminNewProductPage() {
  const empty = { name: "", tagline: "", description: "", primaryCategory: "dry-fruits" as const, categories: [], images: {}, uses: [], note: "", featured: false };
  return <EditorPage title="Add product" load={async (mode) => <ProductForm initial={empty} packs={[]} mode={mode} />} />;
}
