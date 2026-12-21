import Link from "next/link";
import { adminConfigured } from "@/lib/admin-auth";
import { currentAdmin, legacyLoginEnabled } from "@/lib/auth/admin";
import { mediaMode, type MediaMode } from "@/lib/media/storage";
import { AdminLogin } from "../AdminControls";

/** Shell and sign-in gate of the content editor pages (`catalog:write`). `load` runs only for staff who may edit. */
export async function EditorPage({ title, load }: { title: string; load: (mode: MediaMode) => Promise<React.ReactNode> }) {
  if (!adminConfigured())
    return (
      <div className="container-site py-20">
        <h1 className="text-display-sm">Admin not configured</h1>
      </div>
    );
  const admin = await currentAdmin();
  if (!admin) return <AdminLogin emailRequired={!legacyLoginEnabled()} />;
  if (!admin.can("catalog:write"))
    return (
      <div className="container-site py-20">
        <h1 className="text-display-sm">Not allowed</h1>
        <p className="mt-3 text-[14px]">Editing the shop needs an owner or catalog account.</p>
      </div>
    );
  const mode = mediaMode();
  return (
    <div className="container-site max-w-[1080px] py-10">
      <Link href="/admin?tab=products" className="text-[13px] underline">
        Back to admin
      </Link>
      <h1 className="mt-2 text-display-sm">{title}</h1>
      {mode === "off" && (
        <p role="status" className="mt-4 rounded-[10px] bg-butter px-4 py-3 text-[13px]">
          Uploads are off because no Vercel Blob store is connected to this project. Everything else on this page works.
        </p>
      )}
      <div className="mt-6">{await load(mode)}</div>
    </div>
  );
}
