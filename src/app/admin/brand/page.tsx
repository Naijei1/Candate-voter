import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { AdminDenied } from "@/components/admin/AdminDenied";
import { BrandTools } from "@/components/admin/BrandTools";
import { adminActor } from "@/lib/auth/guards";
import { loadSiteCopy } from "@/lib/content/store";
import { currentUser } from "@/lib/auth/session";

export const metadata = buildMetadata("Branding", "/admin/brand");
export const dynamic = "force-dynamic";

export default async function BrandAdminPage() {
  const user = await currentUser();
  const admin = await adminActor();
  if (!admin) return <AdminDenied title="Branding" signedIn={!!user} />;
  const copy = await loadSiteCopy();
  return (
    <article className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <p><Link href="/admin">Admin</Link></p>
      <h1>Branding and copy</h1>
      <p>Empty fields stay off the public site. Do not invent a biography.</p>
      <BrandTools initial={copy} />
    </article>
  );
}
