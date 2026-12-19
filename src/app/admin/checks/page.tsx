import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { AdminDenied } from "@/components/admin/AdminDenied";
import { CheckForm } from "@/components/admin/CheckForm";
import { adminActor } from "@/lib/auth/guards";
import { currentUser } from "@/lib/auth/session";

export const metadata = buildMetadata("Last checked", "/admin/checks");
export const dynamic = "force-dynamic";

export default async function ChecksAdminPage() {
  const user = await currentUser();
  const admin = await adminActor();
  if (!admin) return <AdminDenied title="Last checked" signedIn={!!user} />;
  return (
    <article className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <p><Link href="/admin">Admin</Link></p>
      <h1>Last checked</h1>
      <p>The time and note show on the race or candidate page. The admin email does not.</p>
      <CheckForm />
    </article>
  );
}
