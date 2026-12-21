import type { Metadata } from "next";
import { EditorPage } from "@/components/admin/content/EditorPage";
import { MediaLibrary } from "@/components/admin/content/MediaLibrary";
import { listMedia } from "@/lib/media/assets";

export const metadata: Metadata = { title: "Photos and videos", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminMediaPage() {
  return <EditorPage title="Photos and videos" load={async (mode) => <MediaLibrary initial={await listMedia()} mode={mode} />} />;
}
