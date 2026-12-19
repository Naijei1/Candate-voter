import { buildMetadata } from "@/lib/core/index";
import { adminAccess, AdminPage } from "@/components/admin/AdminPage";
import { ReviewList } from "@/components/admin/ReviewList";
import { createDynamoRepository } from "@/lib/data/repository";

export const metadata = buildMetadata("Review queue", "/admin/corrections");
export const dynamic = "force-dynamic";

export default async function CorrectionsQueuePage() {
  const { admin, denied } = await adminAccess("Review queue");
  if (!admin) return denied;
  try {
    const items = await createDynamoRepository().listCorrections(50);
    return (<AdminPage title="Review queue"><p>new, reviewing, fixed, or rejected. Reports are not published on the race page.</p><ReviewList items={items} /></AdminPage>);
  } catch (error) {
    console.error("corrections list failed:", error instanceof Error ? error.name : "Error");
    return (<article className="wrap"><h1>Review queue</h1><p className="notice [padding:12px_16px] rounded-card [background:var(--surface)] text-(--text) notice-error" role="alert">Could not load reports.</p></article>);
  }
}
