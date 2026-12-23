import { Section, PageShell, SourceFooter } from "@/components/layout";
import { TextLink, PartyTag } from "@/components/ui";
import { StatePick } from "@/components/tv/RaceCard";
import { ExtLink } from "@/components/tv/ExtLink";
import { governors, GOVERNORS_AS_OF, GOVERNORS_SOURCE, hasGovernorRecord } from "@/lib/officials";
import { dayLabel, partyInfo } from "@/lib/model";

export function termLine(term: string): string {
  return term
    .replace(/Elected [^.]+ for four years\./, "Four-year term.")
    .replace(/\s*Did not run in \d{4}\./, "")
    .trim();
}

export default function OfficeholdersPage() {
  const rows = governors().slice().sort((a, b) => a.stateName.localeCompare(b.stateName, "en"));
  return (
    <PageShell nested crumbs={[{ label: "Officeholders" }]} title="Officeholders">
      <p className="lede">Pick a state to see its members of Congress. Governors in all 50 states are listed below.</p>
      <Section grouped headingId="h-us" title="Members of Congress in every state" sub="Each state’s current U.S. Senators and Representatives.">
        <StatePick to="delegation" label="State" />
      </Section>
      <Section grouped headingId="h-gov" title="Governors">
        <ul className="grid gap-4" role="list">
          {rows.map((row) => (
            <li key={row.state} className="oh-card flex flex-col gap-1 p-4 card">
              <b>{hasGovernorRecord(row) ? row.name : "Governor record missing"}</b>
              {hasGovernorRecord(row) ? <PartyTag party={partyInfo(row.party)} size="sm" /> : null}
              <p>{row.stateName}</p>
              {row.sources[0] ? <ExtLink href={row.sources[0].url} icon>{row.sources[0].title}</ExtLink> : <TextLink href={GOVERNORS_SOURCE.url}>{GOVERNORS_SOURCE.name}</TextLink>}
            </li>
          ))}
        </ul>
        <SourceFooter source>
          <ExtLink href={GOVERNORS_SOURCE.url} icon>{GOVERNORS_SOURCE.name}</ExtLink>, checked {dayLabel(GOVERNORS_AS_OF)}.
        </SourceFooter>
      </Section>
    </PageShell>
  );
}
