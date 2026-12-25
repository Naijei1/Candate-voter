import { Section, PageShell, SourceFooter } from "@/components/layout";
import { TextLink, PartyTag } from "@/components/ui";
import { StateMap } from "@/components/tv/NationalRaces";
import { SourceText } from "@/components/tv/SourceText";
import { PersonPortrait } from "@/components/tv/PersonPortrait";
import { governors, GOVERNORS_AS_OF, GOVERNORS_SOURCE, hasGovernorRecord } from "@/lib/officials";
import { dayLabel, partyInfo } from "@/lib/model";
import { photoForOffice } from "@/lib/photos";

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
      <p className="lede">Choose a state to see its members of Congress. Governors in all 50 states are listed below.</p>
      <Section grouped headingId="h-us" title="Members of Congress in every state" sub="Each state’s current U.S. Senators and Representatives.">
        <StateMap id="state-pick-delegation" label="Members of Congress by state" to={["delegation"]} />
      </Section>
      <Section grouped headingId="h-gov" title="Governors">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="list">
          {rows.map((row) => (
            <li key={row.state} className="oh-card flex gap-4 items-start p-4 card">
              {hasGovernorRecord(row) ? <PersonPortrait name={row.name} photo={photoForOffice(`gov-${row.state}`, row.name)} /> : null}
              <div className="flex flex-col gap-1 items-start min-w-0">
                <b>{hasGovernorRecord(row) ? row.name : "Governor record missing"}</b>
                {hasGovernorRecord(row) ? <PartyTag party={partyInfo(row.party)} size="sm" /> : null}
                <p>{row.stateName}</p>
                <TextLink className="tap" href={`/states/${row.state.toLowerCase()}`}>See {row.stateName}</TextLink>
              </div>
            </li>
          ))}
        </ul>
        <SourceFooter source>
          <SourceText href={GOVERNORS_SOURCE.url}>{GOVERNORS_SOURCE.name}</SourceText>, checked {dayLabel(GOVERNORS_AS_OF)}. <TextLink href="/sources#credits">Photo credits</TextLink>.
        </SourceFooter>
      </Section>
    </PageShell>
  );
}
