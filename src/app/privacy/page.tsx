import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { Crumbs } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";

export const metadata = buildMetadata("Privacy", "/privacy");

export default function PrivacyPage() {
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 prose">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Privacy" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Privacy</h1>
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
    </div>
  );
}
