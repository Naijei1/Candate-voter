import { PageShell } from "@/components/page/PageShell";
import { Section } from "@/components/page/Section";
import { pageMeta } from "@/lib/core/meta";
import { buttonClass } from "@/components/ui";
import { NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/states";

export const metadata = pageMeta({ title: "Ballot measures", path: "/measures" });

const FIELDS = ["The official title and full text", "A plain-English summary", "What a yes vote and a no vote mean", "The official fiscal estimate", "Arguments for and against, from the official voter guide"];

export default function MeasuresPage() {
  const state = stateConfig();
  return (
    <PageShell
      title="Ballot measures"
      crumbs={[{ href: "/", label: "Home" }, { label: "Ballot measures" }]}
      lede={<>No {state.cycle} statewide ballot measure for {state.name} is in our records. The state election office has the official list.</>}
    >
      <p>
        <ExtLink className={buttonClass({variant:"ghost",size:"sm"})} href={state.electionOffice.href} icon>
          {state.name} election office
        </ExtLink>
      </p>
      <NextNote>Certified statewide measures, each with its own page.</NextNote>
      <Section headingId="h-mf" title="What each measure page will show">
        <ul className="ruled-l [&_li]:max-w-[none] [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:[padding:10px_0] [&_li]:min-h-[44px] [&_li]:flex [&_li]:items-center [border-top:1px_solid_var(--border)] mt-[12px]" role="list">
          {FIELDS.map((field) => (
            <li key={field}>{field}</li>
          ))}
        </ul>
      </Section>
      <Section headingId="h-jud" title="Judicial and school-board contests">
        <p>Not covered. We cover federal races only.</p>
      </Section>
    </PageShell>
  );
}
