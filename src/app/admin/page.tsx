import { TextLink } from "@/components/ui/TextLink";
import { buildMetadata } from "@/lib/seo";
import { AdminDenied } from "@/components/admin/AdminDenied";
import { adminActor } from "@/lib/auth/guards";
import { currentUser } from "@/lib/auth/session";

export const metadata = buildMetadata("Admin", "/admin");
export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const user = await currentUser();
  const admin = await adminActor();
  if (!admin) return <AdminDenied title="Admin" signedIn={!!user} />;
  return (
    <article className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] page-root page-top [padding-top:var(--page-top)]">
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">Admin</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">Signed in as {admin.email}.</p>
      <ul className="plain-list admin-l">
        <li><TextLink href="/admin/brand">Branding and copy</TextLink></li>
        <li><TextLink href="/admin/corrections">Review queue</TextLink></li>
        <li><TextLink href="/admin/checks">Last checked</TextLink></li>
        <li><TextLink href="/admin/features">Feature status</TextLink></li>
      </ul>
    </article>
  );
}
