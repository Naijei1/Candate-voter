import { partyClass } from "./Congress";
import { ViewAll } from "@/components/blocks";

import { NavigationLink as Link, Face, PartyTag, Icon, TextLink } from "@/components/ui";
import { type PersonView, RaceView, type FederalRace, FederalRecords } from "@/lib/view";
import { dayLabel } from "@/lib/model";
import { ExtLink } from "@/components/tv/ExtLink";
import { Section, SourceFooter, EntityCard, WhereToVote } from "@/components/layout";
import type { ReactNode } from "react";
export function RaceCard({ person }: { person: PersonView }) {
  return <li className="flex">
    <Link data-block className="card cand" href={`/candidates/${person.id}`}>
      <Face person={person} size="lg" eager />
      <span className="cand-b">
        <span className="cand-n"><b>{person.name}</b></span>
        <PartyTag party={person.party} size="sm" />
      </span>
      <Icon name="right" size="sm" />
    </Link>
  </li>;
}
export function RaceCards({ race }: { race: RaceView }) { return (<ul className="p-0 my-4 grid gap-3 md:grid-cols-2 md:auto-rows-fr" role="list" aria-label={`Candidates for ${race.title}`}>{race.people.map((person) => (<RaceCard key={person.id} person={person} />))}</ul>); }
function count(n: number): string { return n === 1 ? "1 candidate" : `${n} candidates`; }
export function RaceRow({ race, yours }: { race: RaceView; yours?: boolean }) { return <Link data-block className="race-row" href={`/races/${race.raceId}`}>
    <span className="grow"><b>{race.title}</b><span className="block muted">{count(race.people.length)}</span></span>
    <span className="race-faces" aria-hidden="true">{race.people.map(person => <Face key={person.id} person={person} />)}</span>{yours && <b>Your district</b>}<Icon name="right" size="sm" /></Link>; }
export { count as candidateCount };
export function FederalRaceRow({ race }: { race: FederalRace }) {
  return (<EntityCard as="li" href={`/races/${race.raceId}`} title={race.title} badge={<span className="sm">{race.empty ? "No FEC Form 2 filing in our records yet" : `${race.candidates.length} filed with the FEC`}</span>} >
      {race.candidates.length ? (<ul className="flex flex-col gap-2 mt-2" role="list">
          {race.candidates.map((person) => (<li key={person.id} className="flex items-center gap-3"><Face person={{ name: person.name, photo: person.photo }} /><span>{person.fecUrl ? (<ExtLink href={person.fecUrl}>{person.name}</ExtLink>) : ( person.name )}{" "}<span className={`muted${partyClass(person.party)}`}>{person.party}</span>{person.writeIn ? <span className="sm"> · write-in</span> : null}</span></li>))}
        </ul>) : null}</EntityCard>); }
export function FederalRaces({ records, stateName, cycle, fallback }: { records: FederalRecords; stateName: string; cycle: number; fallback?: ReactNode }) {
  return (<Section grouped id="races" headingId="h-fr" title={<>{stateName} federal races, {cycle}</>} sub="People who filed FEC Form 2 to run. A filing is not the same as being on the ballot." >
      {records.status === "ok" ? (<> <p>These people filed FEC Form 2. A filing does not mean they were on the ballot.</p> <ul className="flex flex-col" role="list">{records.races.map((race) => (<FederalRaceRow key={race.raceId} race={race} />))}</ul>
          <SourceFooter source><ExtLink href="https://www.fec.gov/data/" icon>Federal Election Commission (FEC)</ExtLink>{" "}Form 2 filings{records.refreshedAt ? `, refreshed ${dayLabel(records.refreshedAt.slice(0, 10))}` : ""}. <TextLink href="/sources#credits">Photo credits</TextLink>.</SourceFooter>
        </>) : (fallback ?? <p>The FEC filing records for {stateName} did not load. Try again shortly.</p>)}</Section>); }
export { WhereToVote };
export function RaceSection({ race, children }: { race: RaceView; children?: React.ReactNode }) { const href = `/races/${race.raceId}`;
  const action = <ViewAll href={href}>{children ? "Race page" : "View race"}</ViewAll>; return (
    <Section headingId={`${children ? "g" : "h"}-${race.raceId}`} className={children ? "mt-10" : undefined} title={race.title} sub={race.subtitle} action={action}> <RaceCards race={race} /> {children} </Section> ); }
export * from "./Congress";
export * from "./Delegation";
export * from "./News";
export * from "./LocalGovernment";
export * from "./StateExplorer";
