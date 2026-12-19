import { buildMetadata } from "@/lib/core/index";
import { adminAccess, AdminPage } from "@/components/admin/AdminPage";
import { BrandTools } from "@/components/admin/BrandTools";
import { loadSiteCopy } from "@/lib/content/index";

export const metadata = buildMetadata("Branding", "/admin/brand");
export const dynamic = "force-dynamic";

export default async function BrandAdminPage() {
  const { admin, denied } = await adminAccess("Branding");
  if (!admin) return denied;
  const copy = await loadSiteCopy();
  return (<AdminPage title="Branding and copy"><p>Empty fields stay off the public site. Do not invent a biography.</p><BrandTools initial={copy} /></AdminPage>);
}
