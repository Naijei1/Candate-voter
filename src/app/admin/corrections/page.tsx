import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { AdminDenied } from "@/components/admin/AdminDenied";
import { ReviewList } from "@/components/admin/ReviewList";
import { adminActor } from "@/lib/auth/guards";
import { createDynamoRepository } from "@/lib/data/repository";
import { currentUser } from "@/lib/auth/session";

export const metadata = buildMetadata("Review queue", "/admin/corrections");
export const dynamic = "force-dynamic";

export default async function CorrectionsQueuePage() {
  const user = await currentUser();
  const admin = await adminActor();
  if (!admin) return <AdminDenied title="Review queue" signedIn={!!user} />;
  try {
    const items = await createDynamoRepository().listCorrections(50);
    return (
      <article className={wrapperClasses}>
        <p><Link href="/admin">Admin</Link></p>
        <h1>Review queue</h1>
        <p>new, reviewing, fixed, or rejected. Reports are not published on the race page.</p>
        <ReviewList items={items} />
      </article>
    );
  } catch (error) {
    console.error("corrections list failed:", error instanceof Error ? error.name : "Error");
    return (
      <article className={wrapperClasses}>
        <h1>Review queue</h1>
        <p className="notice [padding:12px_16px] rounded-[12px] [background:var(--surface)] text-(--text) [&_p]:max-w-[none] notice-error" role="alert">Could not load reports.</p>
      </article>
    );
  }
}

const wrapperClasses = [
  "wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto]",
  "[max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]",
  "[&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0",
].join(" ");
