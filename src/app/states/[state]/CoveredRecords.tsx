import { Section, SourceFooter } from "@/components/layout";
import { Portrait, TextLink, PartyTag } from "@/components/ui";
import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine, DelegationList, NewsSources } from "@/components/tv/RaceCard";
import { ExtLink } from "@/components/tv/ExtLink";
import { MoneyFilter } from "@/components/tv/client/MoneyFilter";
import { MoneyList } from "@/components/tv/money";
import { memberByBioguide, delegationFor, type CongressMember } from "@/lib/officials";
import { initials, partyInfo, newsDirectory, type FullStateConfig } from "@/lib/model";
import { kyStatewide, type StatewideOfficial, allRaces, pacs, portraitFor } from "@/lib/view";
import { termLine } from "@/app/officeholders/Officeholders";
import type { MemberDecor } from "@/components/tv/Delegation";

type Row = { key: string; bioguide: string; name: string; url: string; party: string; line: string; photo: string | null };

function Person({ row }: { row: Row }) {
  return (
    <li className="oh-card flex gap-4 items-start p-4 card">
      <span className={`oph w-16 h-20 rounded-card overflow-hidden flex-none grid place-items-center${row.photo ? "" : " noimg"}`}>{row.photo ? <Portrait src={row.photo} alt="" width={64} height={80} /> : <span className="ini">{initials(row.name)}</span>}</span>
      <div className="flex flex-col gap-1 items-start min-w-0">
        <b><ExtLink href={row.url} icon>{row.name}</ExtLink></b>
        <PartyTag party={partyInfo(row.party)} size="sm" />
        <p>{row.line}</p>
        <SocialLinks name={row.name} social={memberByBioguide(row.bioguide)?.social} />
        <CommitteeRoles bioguide={row.bioguide} name={row.name} />
      </div>
    </li>
  );
}

function statewideRow(person: StatewideOfficial): Row {
  return { key: person.id, bioguide: person.id, name: person.name, url: person.officialSite, party: person.party, line: `${person.office}. ${termLine(person.term)}`, photo: person.photo?.src ?? null };
}

function memberDecor(member: CongressMember, races: ReturnType<typeof allRaces>, senators: readonly StatewideOfficial[]): MemberDecor {
  const race = races.find((item) => item.people.some((person) => member.fecIds.includes(person.id))) ?? (member.office === "house" ? races.find((item) => item.office === "house" && Number(item.district) === member.district) : races.find((item) => item.office === "senate"));
  const senator = senators.find((person) => person.id === member.bioguide);
  return {
    photo: member.fecIds.map((id) => portraitFor(id)?.src).find(Boolean) ?? senator?.photo?.src ?? null,
    race: race ? { href: `/races/${race.raceId}`, title: race.title } : null,
    term: senator ? termLine(senator.term) : undefined,
  };
}

export function CoveredRecords({ state }: { state: FullStateConfig }) {
  const races = allRaces(state);
  const { senators, officers } = kyStatewide();
  const keyOf = (office: string, district?: string | null) => (office === "senate" ? "senate" : String(Number(district)));
  const sets = Object.fromEntries(races.map((race) => [keyOf(race.office, race.district), <Section key={race.raceId} headingId={`f-${race.raceId}`} title={<TextLink href={`/races/${race.raceId}?tab=money`}>{race.title}</TextLink>} className="sec mt-8" titleClassName="sec-t sm"><MoneyList race={race} /></Section>]));
  const repeatGivers = pacs().filter((pac) => new Set(pac.gifts.map((gift) => gift.candidateId)).size > 1);
  const news = newsDirectory(state.code);
  return (
    <>
      <div id="incoming" />
      <DelegationList delegation={delegationFor(state.code)} stateName={state.name} decorate={(member) => memberDecor(member, races, senators)} />
      <Section grouped id="statewide" headingId="o-w" title="Statewide offices">
        <ul className="grid gap-4">{officers.map((person) => <Person key={person.id} row={statewideRow(person)} />)}</ul>
        <SourceFooter>
          Source:{" "}
          {[...new Map(officers.flatMap((person) => person.sources).map((source) => [source.url, source])).values()].map((source, index) => (
            <span key={source.url}>{index ? "; " : ""}<ExtLink href={source.url} icon>{source.name}</ExtLink></span>
          ))}
        </SourceFooter>
        <SocialSourceLine />
        <CommitteeSourceLine />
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
    </>
  );
}
