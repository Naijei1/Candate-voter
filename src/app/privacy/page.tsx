import { PageShell } from "@/components/page/PageShell";
import { pageMeta } from "@/lib/core/meta";
import Link from "next/link";
import { ExtLink } from "@/components/tv/ExtLink";

export const metadata = pageMeta({ title: "Privacy", path: "/privacy" });

export default function PrivacyPage() {
  return (
    <PageShell nested className="prose"
      crumbs={[{ href: "/", label: "Home" }, { label: "Privacy" }]}
      title="Privacy"
    >
      <ul className="checks flex flex-col gap-[10px] mb-[24px] [&_li]:flex [&_li]:gap-[10px] [&_li]:items-start [&_.ic]:text-(--ok) [&_.ic]:mt-[4px]">
        <li>Your county, follows and alert choices stay in this browser.</li>
        <li>We never ask for your address and never sell personal information or use it for advertising.</li>
        <li>GoatCounter counts page views without cookies.</li>
        <li>
          <span>
            We record an approximate city from your IP address, then discard the address. We use no cookies for this.
            <ExtLink href="https://db-ip.com" className="flex min-h-[44px] w-fit items-center">IP Geolocation by DB-IP</ExtLink>
          </span>
        </li>
        <li>Ask answers from our records and does not store your question.</li>
        <li>Error reports go to private review.</li>
      </ul>
      <h2 className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">Contact</h2>
      <p>See <Link href="/contact">Contact</Link> for questions.</p>
    </PageShell>
  );
}
