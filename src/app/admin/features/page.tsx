import { buildMetadata } from "@/lib/core/index";
import { adminAccess, AdminPage } from "@/components/admin/AdminPage";
import { FEATURES } from "@/lib/content/index";

export const metadata = buildMetadata("Feature status", "/admin/features");
export const dynamic = "force-dynamic";

export default async function FeaturesAdminPage() {
  const { admin, denied } = await adminAccess("Feature status");
  if (!admin) return denied;
  return (<AdminPage title="Feature status">
      <p>working, demo, awaiting content, or planned. This list is not edited here.</p>
      <table><thead><tr><th>Feature</th><th>Status</th><th>Note</th></tr></thead><tbody>{FEATURES.map((feature) => (<tr key={feature.id}><td>{feature.name}</td><td>{feature.status}</td><td>{feature.note}</td></tr>))}</tbody></table></AdminPage>);
}
