import { Section, PageShell, SourceFooter } from "@/components/layout";
import { Portrait, TextLink, PartyTag } from "@/components/ui";
import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine, StatePick } from "@/components/tv/RaceCard";
import { ExtLink } from "@/components/tv/ExtLink";
import { governors, GOVERNORS_AS_OF, GOVERNORS_SOURCE, hasGovernorRecord, memberByBioguide } from "@/lib/officials";
import { dayLabel, initials, partyInfo, stateConfig } from "@/lib/model";
import { currentKentuckyOfficeholders, KY_CONGRESSIONAL_ROSTER_SOURCE, kyStatewide, type StatewideOfficial, portraitFor, allRaces } from "@/lib/view";

type Row = { key: string; bioguide: string; name: string; url: string; party: string; line: string; photo: string | null; race?: { href: string; title: string } | null };

export function termLine(term: string): string {
  return term
    .replace(/Elected [^.]+ for four years\./, "Four-year term.")
    .replace(/\s*Did not run in \d{4}\./, "")
    .trim();
}

function Person({ row }: { row: Row }) {
  return (
    <li className="oh-card flex gap-4 items-start p-4 card">
      <span className={`oph w-16 h-20 rounded-card overflow-hidden flex-none grid place-items-center${row.photo ? "" : " noimg"}`}>{row.photo ? <Portrait src={row.photo} alt="" width={64} height={80} /> : <span className="ini">{initials(row.name)}</span>}</span>
      <div className="flex flex-col gap-1 items-start min-w-0">
        <b><ExtLink href={row.url} icon>{row.name}</ExtLink></b>
        <PartyTag party={partyInfo(row.party)} size="sm" />
        <p>{row.line}</p>
        {row.race ? <p><span className="muted">2026 race: </span><TextLink href={row.race.href}>{row.race.title}</TextLink></p> : null}
        <SocialLinks name={row.name} social={memberByBioguide(row.bioguide)?.social} />
        <CommitteeRoles bioguide={row.bioguide} name={row.name} />
      </div>
    </li>
  );
}

function statewideRow(person: StatewideOfficial): Row {
  return { key: person.id, bioguide: person.id, name: person.name, url: person.officialSite, party: person.party, line: `${person.office}. ${termLine(person.term)}`, photo: person.photo?.src ?? null };
}

export default function OfficeholdersPage() {
  const state = stateConfig("KY");
  const races = allRaces(state);
  const raceFor = (fecIds: readonly string[]) => {
    const race = races.find((item) => item.people.some((person) => fecIds.includes(person.id)));
    return race ? { href: `/races/${race.raceId}`, title: race.title } : null;
  };
  const members = currentKentuckyOfficeholders();
  const { senators, officers } = kyStatewide();
  const senateRows: Row[] = senators.map(statewideRow);
  const houseRows: Row[] = members.filter((member) => member.office === "house").sort((a, b) => (a.district ?? 0) - (b.district ?? 0)).map((member) => ({
    key: member.bioguide,
    bioguide: member.bioguide,
    name: member.name,
    url: member.url,
    party: member.party,
    line: `District ${member.district}. Term ends ${dayLabel(member.termEnd)}.`,
    photo: member.fecIds.map((id) => portraitFor(id)?.src).find(Boolean) ?? null,
    race: raceFor(member.fecIds),
  }));
  const rows = governors().slice().sort((a, b) => a.stateName.localeCompare(b.stateName, "en"));
  return (
    <PageShell nested crumbs={[{ label: "Officeholders" }]} title="Officeholders">
      <p className="lede">Pick a state to see its members of Congress. Governors in all 50 states are listed below.</p>
      <Section grouped headingId="h-us" title="Members of Congress in every state" sub="Each state’s current U.S. Senators and Representatives.">
        <StatePick to="delegation" label="State" />
      </Section>
      <Section grouped headingId="o-ky" title="Kentucky officeholders" sub="Current members of Congress and statewide officers in Kentucky.">
        <p className="muted">Pick another state above to see its members of Congress.</p>
      </Section>
      <Section grouped headingId="o-s" title="U.S. Senate">
        <ul className="grid gap-4 sm:grid-cols-2">{senateRows.map((row) => <Person key={row.key} row={row} />)}</ul>
      </Section>
      <Section grouped headingId="o-h" title="U.S. House">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{houseRows.map((row) => <Person key={row.key} row={row} />)}</ul>
        <SourceFooter source><ExtLink href={KY_CONGRESSIONAL_ROSTER_SOURCE} icon>Congress legislators, current members</ExtLink></SourceFooter>
        <SocialSourceLine />
        <CommitteeSourceLine />
      </Section>
      <Section grouped headingId="o-w" title="Statewide offices">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{officers.map((person) => <Person key={person.id} row={statewideRow(person)} />)}</ul>
        <SourceFooter>
          Source:{" "}
          {[...new Map(officers.flatMap((person) => person.sources).map((source) => [source.url, source])).values()].map((source, index) => (
            <span key={source.url}>{index ? "; " : ""}<ExtLink href={source.url} icon>{source.name}</ExtLink></span>
          ))}
        </SourceFooter>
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
