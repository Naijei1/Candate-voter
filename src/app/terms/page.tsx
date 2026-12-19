import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { Crumbs } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/states";

export const metadata = buildMetadata("Terms", "/terms");

export default function TermsPage() {
  const state = stateConfig();
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 prose">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Terms" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Terms</h1>
      <p>THE VOTE uses public sources linked on each page and does not endorse candidates.</p>
      <p>Check official results with the <ExtLink href={state.results.official.href}>{state.results.sourceName}</ExtLink>.</p>
      <p>See the <Link href="/privacy">privacy policy</Link>.</p>
      <p><Link href="/contact">Contact</Link> · <Link href="/contact#corrections">Corrections</Link></p>
    </div>
  );
}
