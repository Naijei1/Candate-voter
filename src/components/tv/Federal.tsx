import { Section } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { EntityCard } from "@/components/page/EntityCard";
import { ExtLink } from "@/components/tv/ExtLink";
import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine } from "@/components/tv/Congress";
import { CONGRESS_SOURCE, seatLabel, type Delegation } from "@/lib/congress/officeholders";
import type { CongressMember } from "@/lib/congress/legislators";
import { dayLabel } from "@/lib/format";
import type { FederalRace, FederalRecords } from "@/lib/tv/federal";

function partyClass(party: string): string {
  if (/^democrat/i.test(party)) return " dem";
  if (/^republican/i.test(party)) return " rep";
  return "";
}

function Member({ member }: { member: CongressMember }) {
  return (
    <li className={`dg-m grid flex-col gap-[4px] [padding:16px_0] [border:0] [border-left:4px_solid_var(--line-2)] rounded-none [background:none] [&.dem]:[border-left:6px_solid_var(--party-d)] [&.rep]:[border-left:6px_solid_var(--party-r)] [&_span]:text-(--text-muted) [&_span]:text-[16px] [&_.sm]:text-[14px] [&_.sm]:text-(--text-subtle) [&_.xl]:mt-[4px] [&_.xl]:min-h-[44px] [&_.xl]:inline-flex [&_.xl]:items-center [&_b]:[overflow-wrap:anywhere] [&_.cm-r]:text-(--text) [&_.cm-lead_b]:text-(--text) grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [column-gap:32px] [row-gap:2px] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none] [&.dem]:grid [&.dem]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [&.dem]:[column-gap:32px] [&.dem]:[row-gap:2px] [&.dem]:[padding:16px_0] [&.dem]:[border:0] [&.dem]:[border-bottom:1px_solid_var(--border)] [&.dem]:rounded-none [&.dem]:[background:none] [&.dem]:[box-shadow:none] [&.dem]:max-w-[none] [&.rep]:grid [&.rep]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [&.rep]:[column-gap:32px] [&.rep]:[row-gap:2px] [&.rep]:[padding:16px_0] [&.rep]:[border:0] [&.rep]:[border-bottom:1px_solid_var(--border)] [&.rep]:rounded-none [&.rep]:[background:none] [&.rep]:[box-shadow:none] [&.rep]:max-w-[none] [&_>_b]:[grid-column:1] [&_>_b]:text-[18px] [&_>_span:first-of-type]:[grid-column:1] [&_>_.inc-s]:[grid-column:2] [&_>_.sm]:[grid-column:2] [&_>_.xl]:[grid-column:3] [&_>_.xl]:[grid-row:1] [&_>_.xl]:mt-0 [&_>_.soc]:[grid-column:3] [&_>_.soc]:[grid-row:2_/_span_2] [&_>_.soc]:mt-0 [&_>_.cm]:[grid-column:1_/_-1] [@media(max-width:760px)]:grid-cols-[1fr] [@media(max-width:760px)]:[&.dem]:grid-cols-[1fr] [@media(max-width:760px)]:[&.rep]:grid-cols-[1fr] [@media(max-width:760px)]:[&_>_*]:[grid-column:1]! [@media(max-width:760px)]:[&_>_*]:[grid-row:auto]!${partyClass(member.party)}`}>
      <b>{member.name}</b>
      <span>{seatLabel(member)} · {member.party}</span>
      <span className="sm">Term ends {dayLabel(member.termEnd)}</span>
      {member.url ? (
        <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={member.url} icon>Official website</ExtLink>
      ) : null}
      <SocialLinks name={member.name} social={member.social} />
      <CommitteeRoles bioguide={member.bioguide} name={member.name} />
    </li>
  );
}

export function DelegationList({ delegation, stateName, headingId = "h-dg" }: { delegation: Delegation; stateName: string; headingId?: string }) {
  return (
    <Section
      grouped
      id="delegation"
      headingId={headingId}
      title={<>{stateName} in Congress now</>}
      sub={<>{delegation.senators.length} U.S. Senators and {delegation.representatives.length} U.S. Representatives serving today.</>}
    >
      <ul className="grid-cols-[repeat(auto-fill,_minmax(min(100%,_260px),_1fr))] gap-[12px] block [border-top:1px_solid_var(--border)]" role="list">
        {delegation.senators.map((member) => (
          <Member key={member.bioguide} member={member} />
        ))}
        {delegation.representatives.map((member) => (
          <Member key={member.bioguide} member={member} />
        ))}
        {delegation.vacantDistricts.map((code) => (
          <li key={code} className="dg-m grid flex-col gap-[4px] [padding:16px_0] [border:0] [border-left:4px_solid_var(--line-2)] rounded-none [background:none] [&.dem]:[border-left:6px_solid_var(--party-d)] [&.rep]:[border-left:6px_solid_var(--party-r)] [&_span]:text-(--text-muted) [&_span]:text-[16px] [&_.sm]:text-[14px] [&_.sm]:text-(--text-subtle) [&_.xl]:mt-[4px] [&_.xl]:min-h-[44px] [&_.xl]:inline-flex [&_.xl]:items-center [&_b]:[overflow-wrap:anywhere] [&_.cm-r]:text-(--text) [&_.cm-lead_b]:text-(--text) grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [column-gap:32px] [row-gap:2px] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none] [&.dem]:grid [&.dem]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [&.dem]:[column-gap:32px] [&.dem]:[row-gap:2px] [&.dem]:[padding:16px_0] [&.dem]:[border:0] [&.dem]:[border-bottom:1px_solid_var(--border)] [&.dem]:rounded-none [&.dem]:[background:none] [&.dem]:[box-shadow:none] [&.dem]:max-w-[none] [&.rep]:grid [&.rep]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [&.rep]:[column-gap:32px] [&.rep]:[row-gap:2px] [&.rep]:[padding:16px_0] [&.rep]:[border:0] [&.rep]:[border-bottom:1px_solid_var(--border)] [&.rep]:rounded-none [&.rep]:[background:none] [&.rep]:[box-shadow:none] [&.rep]:max-w-[none] [&_>_b]:[grid-column:1] [&_>_b]:text-[18px] [&_>_span:first-of-type]:[grid-column:1] [&_>_.inc-s]:[grid-column:2] [&_>_.sm]:[grid-column:2] [&_>_.xl]:[grid-column:3] [&_>_.xl]:[grid-row:1] [&_>_.xl]:mt-0 [&_>_.soc]:[grid-column:3] [&_>_.soc]:[grid-row:2_/_span_2] [&_>_.soc]:mt-0 [&_>_.cm]:[grid-column:1_/_-1] [@media(max-width:760px)]:grid-cols-[1fr] [@media(max-width:760px)]:[&.dem]:grid-cols-[1fr] [@media(max-width:760px)]:[&.rep]:grid-cols-[1fr] [@media(max-width:760px)]:[&_>_*]:[grid-column:1]! [@media(max-width:760px)]:[&_>_*]:[grid-row:auto]!">
            <b>{code === "00" ? "At-large seat" : `District ${Number(code)}`}</b>
            <span>No current member in our records.</span>
          </li>
        ))}
      </ul>
      <SourceFooter>
        Source:{" "}
        <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>{" "}
        (public domain), checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}.
      </SourceFooter>
      <SocialSourceLine />
      <CommitteeSourceLine />
    </Section>
  );
}

export function FederalRaceRow({ race }: { race: FederalRace }) {
  return (
    <EntityCard
      as="li"
      href={`/races/${race.raceId}`}
      title={race.title}
      badge={<span className="sm">{race.empty ? "No FEC Form 2 filing in our records yet" : `${race.candidates.length} filed with the FEC`}</span>}
    >
      {race.candidates.length ? (
        <ul className="flex flex-col gap-[6px] mt-[8px] text-[16px] wrap-anywhere" role="list">
          {race.candidates.map((person) => (
            <li key={person.id}>
              {person.fecUrl ? (
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={person.fecUrl}>{person.name}</ExtLink>
              ) : (
                person.name
              )}{" "}
              <span className={`text-(--text-muted)${partyClass(person.party)}`}>{person.party}</span>
              {person.writeIn ? <span className="sm"> · write-in</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </EntityCard>
  );
}

export function FederalRaces({ records, stateName, cycle }: { records: FederalRecords; stateName: string; cycle: number }) {
  return (
    <Section
      grouped
      id="races"
      headingId="h-fr"
      title={<>{stateName} federal races, {cycle}</>}
      sub="People who filed FEC Form 2 to run. A filing is not the same as being on the ballot."
    >
      {records.status === "ok" ? (
        <>
          <ul className="flex flex-col gap-[0] [border-top:1px_solid_var(--border)]" role="list">
            {records.races.map((race) => (
              <FederalRaceRow key={race.raceId} race={race} />
            ))}
          </ul>
          <SourceFooter>
            Source:{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href="https://www.fec.gov/data/" icon>Federal Election Commission (FEC)</ExtLink>{" "}
            Form 2 filings{records.refreshedAt ? `, refreshed ${dayLabel(records.refreshedAt.slice(0, 10))}` : ""}.
          </SourceFooter>
        </>
      ) : (
        <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">The FEC filing records for {stateName} did not load. Try again shortly.</p>
      )}
    </Section>
  );
}
