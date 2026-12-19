import { buttonClass } from "@/components/ui";
import { buildMetadata } from "@/lib/seo";
import { Crumbs, NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/states";

export const metadata = buildMetadata("Ballot measures", "/measures");

const FIELDS = ["The official title and full text", "A plain-English summary", "What a yes vote and a no vote mean", "The official fiscal estimate", "Arguments for and against, from the official voter guide"];

export default function MeasuresPage() {
  const state = stateConfig();
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Ballot measures" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Ballot measures</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        No {state.cycle} statewide ballot measure for {state.name} is in our records. The state election office has the official list.
      </p>
      <p>
        <ExtLink className={buttonClass({variant:"ghost",size:"sm"})} href={state.electionOffice.href} icon>
          {state.name} election office
        </ExtLink>
      </p>
      <NextNote>Certified statewide measures, each with its own page.</NextNote>
      <section className={sectionClasses} aria-labelledby="h-mf">
        <h2 id="h-mf" className={sectionTitleClasses}>
          What each measure page will show
        </h2>
        <ul className="ruled-l [&_li]:max-w-[none] [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:[padding:10px_0] [&_li]:min-h-[44px] [&_li]:flex [&_li]:items-center [border-top:1px_solid_var(--border)] mt-[12px]" role="list">
          {FIELDS.map((field) => (
            <li key={field}>{field}</li>
          ))}
        </ul>
      </section>
      <section className={sectionClasses} aria-labelledby="h-jud">
        <h2 id="h-jud" className={sectionTitleClasses}>
          Judicial and school-board contests
        </h2>
        <p>Not covered. We cover federal races only.</p>
      </section>
    </div>
  );
}

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");
