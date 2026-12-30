import type { Metadata } from "next";
import { adminConfigured } from "@/lib/admin-auth";
import { currentAdmin, legacyLoginEnabled } from "@/lib/auth/admin";
import { AdminLogin } from "@/components/admin/AdminControls";
import { InsightsDashboard } from "@/components/admin/insights/InsightsDashboard";
import { parseRange } from "@/lib/ops/insights";
import { loadInsights } from "@/lib/ops/insights-data";

export const metadata: Metadata = { title: "Admin insights", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Read-only sales dashboard for staff (`admin:read`). Same sign-in gate as `/admin`. */
export default async function AdminInsightsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  if (!adminConfigured())
    return (
      <div className="container-site py-20">
        <h1 className="text-display-sm">Admin not configured</h1>
      </div>
    );
  const admin = await currentAdmin();
  if (!admin) return <AdminLogin emailRequired={!legacyLoginEnabled()} />;
  if (!admin.can("admin:read"))
    return (
      <div className="container-site py-20">
        <h1 className="text-display-sm">Not allowed</h1>
      </div>
    );

  const range = parseRange((await searchParams).range);
  const now = new Date();
  const view = await loadInsights(range, now);
  return (
    <div className="mx-auto w-full max-w-[1480px] px-3 py-6 sm:px-5">
      <InsightsDashboard
        summary={view.summary}
        timeline={view.timeline}
        customers={view.customers}
        activity={view.activity}
        truncated={view.truncated}
        identity={admin.legacy ? "Shared password" : `${admin.label} · ${admin.role}`}
        generatedAt={now.toISOString()}
      />
    </div>
  );
}
