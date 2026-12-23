import { Section, SourceFooter } from "@/components/layout";
import { Portrait, TextLink, PartyTag } from "@/components/ui";
import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine, DelegationList, IncomingList, NewsSources } from "@/components/tv/RaceCard";
import { ExtLink } from "@/components/tv/ExtLink";
import { MoneyFilter } from "@/components/tv/client/MoneyFilter";
import { MoneyList } from "@/components/tv/money";
import { memberByBioguide, delegationFor, incomingFor } from "@/lib/officials";
import { dayLabel, initials, partyInfo, newsDirectory, type FullStateConfig } from "@/lib/model";
import { currentKentuckyOfficeholders, KY_CONGRESSIONAL_ROSTER_SOURCE, kyStatewide, type StatewideOfficial, portraitFor, allRaces, pacs } from "@/lib/view";
import { termLine } from "@/app/officeholders/Officeholders";

type Row = { key: string; bioguide: string; name: string; url: string; party: string; line: string; photo: string | null; race?: { href: string; title: string } | null };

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

export function CoveredRecords({ state }: { state: FullStateConfig }) {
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
  const keyOf = (office: string, district?: string | null) => (office === "senate" ? "senate" : String(Number(district)));
  const sets = Object.fromEntries(races.map((race) => [keyOf(race.office, race.district), <Section key={race.raceId} headingId={`f-${race.raceId}`} title={<TextLink href={`/races/${race.raceId}?tab=money`}>{race.title}</TextLink>} className="sec mt-8" titleClassName="sec-t sm"><MoneyList race={race} /></Section>]));
  const repeatGivers = pacs().filter((pac) => new Set(pac.gifts.map((gift) => gift.candidateId)).size > 1);
  const news = newsDirectory(state.code);
  return (
    <>
      <DelegationList delegation={delegationFor(state.code)} stateName={state.name} />
      <IncomingList delegation={incomingFor(state.code)} stateName={state.name} />
      <Section grouped id="statewide" headingId="o-w" title="Statewide offices">
        <ul className="grid gap-4">{senateRows.map((row) => <Person key={row.key} row={row} />)}</ul>
        <ul className="grid gap-4 mt-4">{officers.map((person) => <Person key={person.id} row={statewideRow(person)} />)}</ul>
        <SourceFooter>
          Source:{" "}
          {[...new Map(officers.flatMap((person) => person.sources).map((source) => [source.url, source])).values()].map((source, index) => (
            <span key={source.url}>{index ? "; " : ""}<ExtLink href={source.url} icon>{source.name}</ExtLink></span>
          ))}
        </SourceFooter>
        <SocialSourceLine />
        <CommitteeSourceLine />
        <SourceFooter source><ExtLink href={KY_CONGRESSIONAL_ROSTER_SOURCE} icon>Congress legislators, current members</ExtLink></SourceFooter>
      </Section>
      <Section grouped id="money" headingId="h-ky-money" title="Campaign money">
        <MoneyFilter races={races.map((race) => ({ key: keyOf(race.office, race.district), label: race.office === "senate" ? "U.S. Senate" : race.short }))} sets={sets} />
        {repeatGivers.length > 0 ? (
          <Section headingId="h-pac" title={<>Political action committees (PACs) that gave to more than one {state.name} campaign</>} titleClassName="sec-t sm">
            <ul className="ruled-l" role="list">{repeatGivers.map((pac) => <li key={pac.committeeId}><TextLink href={`/finance/committees/${pac.committeeId}`}>{pac.name}</TextLink></li>)}</ul>
          </Section>
        ) : null}
      </Section>
      {news ? <div id="news"><NewsSources directory={news} /></div> : null}
      <Section grouped headingId="o-h" title="U.S. House">
        <ul className="grid gap-4">{houseRows.map((row) => <Person key={row.key} row={row} />)}</ul>
      </Section>
    </>
  );
}
