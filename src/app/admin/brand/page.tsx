import { TextLink } from "@/components/ui/TextLink";
import { buildMetadata } from "@/lib/seo";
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
    <article className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
      <p><TextLink href="/admin">Admin</TextLink></p>
      <h1>Branding and copy</h1>
      <p>Empty fields stay off the public site. Do not invent a biography.</p>
      <BrandTools initial={copy} />
    </article>
  );
}
