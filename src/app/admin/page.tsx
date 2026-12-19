import { PageShell } from "@/components/page/PageShell";
import { TextLink } from "@/components/ui/TextLink";
import { buildMetadata } from "@/lib/core/index";
import { adminAccess } from "@/components/admin/AdminPage";

export const metadata = buildMetadata("Admin", "/admin");
export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const { admin, denied } = await adminAccess("Admin");
  if (!admin) return denied;
  return (<PageShell as="article" className="page-top [padding-top:var(--page-top)]" title="Admin" lede={<>Signed in as {admin.email}.</>}>
      <ul className="plain-list admin-l">
        <li><TextLink href="/admin/brand">Branding and copy</TextLink></li>
        <li><TextLink href="/admin/corrections">Review queue</TextLink></li>
        <li><TextLink href="/admin/checks">Last checked</TextLink></li>
        <li><TextLink href="/admin/features">Feature status</TextLink></li></ul></PageShell>);
}
