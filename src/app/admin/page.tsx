import type { Metadata } from "next";
import Link from "next/link";
import { AdminDenied } from "@/components/admin/AdminDenied";
import { adminActor } from "@/lib/auth/guard";
import { currentUser } from "@/lib/auth/session";

export const metadata: Metadata = { alternates: { canonical: "/admin" }, title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const user = await currentUser();
  const admin = await adminActor();
  if (!admin) return <AdminDenied title="Admin" signedIn={!!user} />;
  return (
    <article className="wrap page-root page-top">
      <h1 className="t-h1 pt">Admin</h1>
      <p className="lede">Signed in as {admin.email}.</p>
      <ul className="plain-list admin-l">
        <li>
          <Link href="/admin/brand">Branding and copy</Link>
        </li>
        <li>
          <Link href="/admin/corrections">Review queue</Link>
        </li>
        <li>
          <Link href="/admin/checks">Last checked</Link>
        </li>
        <li>
          <Link href="/admin/features">Feature status</Link>
        </li>
      </ul>
    </article>
  );
}
