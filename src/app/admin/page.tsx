import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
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
    <article className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px] page-top [padding-top:var(--page-top)]">
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Admin</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Signed in as {admin.email}.</p>
      <ul className="plain-list [&.admin-l]:mt-[24px] [&.admin-l]:[border-top:1px_solid_var(--border)] [&.admin-l]:max-w-[none] [&.admin-l_li]:max-w-[none] [&.admin-l_li]:[border-bottom:1px_solid_var(--border)] [&.admin-l_a]:flex [&.admin-l_a]:items-center [&.admin-l_a]:min-h-[56px] [&.admin-l_a]:font-semibold admin-l [&_a]:[margin-block:0]">
        <li><Link href="/admin/brand">Branding and copy</Link></li>
        <li><Link href="/admin/corrections">Review queue</Link></li>
        <li><Link href="/admin/checks">Last checked</Link></li>
        <li><Link href="/admin/features">Feature status</Link></li>
      </ul>
    </article>
  );
}
