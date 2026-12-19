import { buildMetadata } from "@/lib/core/index";
import { adminAccess, AdminPage } from "@/components/admin/AdminPage";
import { CheckForm } from "@/components/admin/CheckForm";

export const metadata = buildMetadata("Last checked", "/admin/checks");
export const dynamic = "force-dynamic";

export default async function ChecksAdminPage() {
  const { admin, denied } = await adminAccess("Last checked");
  if (!admin) return denied;
  return (<AdminPage title="Last checked"><p>The time and note show on the race or candidate page. The admin email does not.</p><CheckForm /></AdminPage>);
}
