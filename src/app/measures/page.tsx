import type { Metadata } from "next";
import { Crumbs, NextNote } from "@/components/tv/bits";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateConfig } from "@/lib/states";

export const metadata: Metadata = { alternates: { canonical: "/measures" }, title: "Ballot measures" };

/** What a measure page will carry once one is certified. Listed as plain text, never as filled-in placeholders. */
const FIELDS = ["The official title and full text", "A plain-English summary", "What a yes vote and a no vote mean", "The official fiscal estimate", "Arguments for and against, from the official voter guide"];

export default function MeasuresPage() {
  const state = stateConfig();
  return (
    <div className="wrap page-root">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "Ballot measures" }]} />
      <h1 className="t-h1 pt">Ballot measures</h1>
      <p className="lede">
        No {state.cycle} statewide ballot measure for {state.name} is in our records. The state election office has the official list.
      </p>
      <p>
        <ExtLink className="btn ghost sm" href={state.electionOffice.href} icon>
          {state.name} election office
        </ExtLink>
      </p>
      <NextNote>Certified statewide measures, each with its own page.</NextNote>
      <section className="sec" aria-labelledby="h-mf">
        <h2 id="h-mf" className="sec-t">
          What each measure page will show
        </h2>
        <ul className="ruled-l" role="list">
          {FIELDS.map((field) => (
            <li key={field}>{field}</li>
          ))}
        </ul>
      </section>
      <section className="sec" aria-labelledby="h-jud">
        <h2 id="h-jud" className="sec-t">
          Judicial and school-board contests
        </h2>
        <p>Not covered. We cover federal races only.</p>
      </section>
    </div>
  );
}
