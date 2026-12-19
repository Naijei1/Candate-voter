import { PageShell } from "@/components/page/PageShell";
import type { Metadata } from "next";
import { Button } from "@/components/ui";
import Link from "next/link";
import { section } from "@/lib/tv/nav";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageShell className="page-top [padding-top:var(--page-top)]"
      title="Page not found"
      lede="We can’t find that page. It may have moved."
    >
      <ul className="plain-list [&.admin-l]:mt-[24px] [&.admin-l]:[border-top:1px_solid_var(--border)] [&.admin-l]:max-w-[none] [&.admin-l_li]:max-w-[none] [&.admin-l_li]:[border-bottom:1px_solid_var(--border)] [&.admin-l_a]:flex [&.admin-l_a]:items-center [&.admin-l_a]:min-h-[56px] [&.admin-l_a]:font-semibold admin-l [&_a]:[margin-block:0]">
        <li><Link href={section("map").href}>Election Map</Link></li>
        <li><Link href={section("races").href}>Races to Watch</Link></li>
        <li><Link href="/search">Search</Link></li>
        <li><Button variant="primary" href="/">Home</Button></li>
      </ul>
    </PageShell>
  );
}
