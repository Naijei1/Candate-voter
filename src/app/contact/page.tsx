import { buildMetadata } from "@/lib/seo";
import { Crumbs } from "@/components/ui/Guide";
import { CorrectionForm } from "@/components/ui/CorrectionForm";
import { httpsUrl } from "@/lib/format";
import { CopyText } from "@/components/ui/CopyText";
import { loadSiteCopy } from "@/lib/content/store";

export const metadata = buildMetadata("Contact", "/contact");
export const dynamic = "force-dynamic";

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ source?: string; candidate?: string }> }) {
  const query = await searchParams;
  const source = typeof query.source === "string" && query.source.length <= 500 ? httpsUrl(query.source) : null;
  const copy = await loadSiteCopy();
  return (
    <article className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 prose">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Contact" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Contact</h1>
      {copy.contactMethod ? <CopyText text={copy.contactMethod} /> : null}
      <h2 className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]" id="corrections">Corrections</h2>
      {copy.correctionsPolicy ? <CopyText text={copy.correctionsPolicy} /> : null}
      {source ? (
        <p><a href={source}>Record you’re reporting</a></p>
      ) : null}
      <CorrectionForm source={source} candidateId={typeof query.candidate === "string" ? query.candidate : undefined} />
    </article>
  );
}
