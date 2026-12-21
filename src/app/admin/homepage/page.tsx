import type { Metadata } from "next";
import { EditorPage } from "@/components/admin/content/EditorPage";
import { HeroForm } from "@/components/admin/content/HeroForm";
import { getHero } from "@/lib/content/hero";

export const metadata: Metadata = { title: "Edit homepage", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminHomepagePage() {
  return <EditorPage title="Homepage hero" load={async (mode) => <HeroForm initial={await getHero()} mode={mode} />} />;
}
