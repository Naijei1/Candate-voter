import { partyClass } from "./Congress";
import { ViewAll } from "@/components/blocks";

import { NavigationLink as Link, Face, PartyTag, WonTag, Icon } from "@/components/ui";
import { isWinner, RESULTS_VISIBLE, winnerName, type PersonView, RaceView, type FederalRace, FederalRecords, electionStatus } from "@/lib/view";
import { dayLabel, stateConfig } from "@/lib/model";
import { ExtLink } from "@/components/tv/ExtLink";
import { Section, SourceFooter, EntityCard, WhereToVote } from "@/components/layout";
function winnerFirst(race: Pick<RaceView, "raceId" | "people">): PersonView[] { return [...race.people].sort((a, b) => Number(isWinner(race.raceId, b.name)) - Number(isWinner(race.raceId, a.name))); }
export function RaceCard({ person, race }: { person: PersonView; race: Pick<RaceView, "raceId"> }) {
  return <li className="flex">
    <Link data-block className="card cand" href={`/candidates/${person.id}`}>
      <Face person={person} size="lg" eager />
      <span className="cand-b">
        <span className="cand-n"><b>{person.name}</b>{isWinner(race.raceId, person.name) && <WonTag />}</span>
        <PartyTag party={person.party} size="sm" />
      </span>
      <Icon name="right" size="sm" />
    </Link>
  </li>;
}
export function RaceCards({ race }: { race: RaceView }) { return (<ul className="p-0 my-4 grid gap-3 md:grid-cols-2" role="list" aria-label={`Candidates for ${race.title}`}>{winnerFirst(race).map((person) => (<RaceCard key={person.id} person={person} race={race} />))}</ul>); }
function count(n: number): string { return n === 1 ? "1 candidate" : `${n} candidates`; }
export function RaceRow({ race, yours }: { race: RaceView; yours?: boolean }) { return <Link data-block className="flex flex-wrap gap-4 items-center py-4" href={`/races/${race.raceId}`}>
    <span className="grow"><b>{race.title}</b><span className="block muted">{count(race.people.length)}</span></span>
    <span className="flex flex-wrap gap-1" aria-hidden="true">{race.people.map(person => <Face key={person.id} person={person} />)}</span> {yours && <b>Your district</b>}<Icon name="right" size="sm" /></Link>; }
export { count as candidateCount };
export function FederalRaceRow({ race }: { race: FederalRace }) {
  return (<EntityCard as="li" href={`/races/${race.raceId}`} title={race.title} badge={<span className="sm">{race.empty ? "No FEC Form 2 filing in our records yet" : `${race.candidates.length} filed with the FEC`}</span>} >
      {race.candidates.length ? (<ul className="flex flex-col gap-2 mt-2" role="list">
          {race.candidates.map((person) => (<li key={person.id}>{person.fecUrl ? (<ExtLink href={person.fecUrl}>{person.name}</ExtLink>) : ( person.name )}{" "}<span className={`muted${partyClass(person.party)}`}>{person.party}</span>{person.writeIn ? <span className="sm"> · write-in</span> : null}</li>))}
        </ul>) : null}</EntityCard>); }
export function FederalRaces({ records, stateName, cycle }: { records: FederalRecords; stateName: string; cycle: number }) {
  return (<Section grouped id="races" headingId="h-fr" title={<>{stateName} federal races, {cycle}</>} sub="People who filed FEC Form 2 to run. A filing is not the same as being on the ballot." >
      {records.status === "ok" ? (<> <ul className="flex flex-col" role="list">{records.races.map((race) => (<FederalRaceRow key={race.raceId} race={race} />))}</ul>
          <SourceFooter source><ExtLink href="https://www.fec.gov/data/" icon>Federal Election Commission (FEC)</ExtLink>{" "}Form 2 filings{records.refreshedAt ? `, refreshed ${dayLabel(records.refreshedAt.slice(0, 10))}` : ""}.</SourceFooter>
        </>) : (<p>The FEC filing records for {stateName} did not load. Try again shortly.</p>)}</Section>); }
export { WhereToVote };
export function ElectionStatus({ raceId, where = false }: { raceId?: string; where?: boolean }) { const state = stateConfig(); const status = electionStatus(state); const winner = raceId ? winnerName(raceId) : null;
  return (<div className="grid gap-1 p-3 card rounded-card my-4"> <p><b>{status.text}</b>{winner ? ` Won: ${winner}.` : status.over && RESULTS_VISIBLE && !raceId ? " Winners are marked “Won.”" : null}</p>
      <p className="flex flex-wrap gap-3">{status.over ? (<ExtLink href={state.results.official.href} icon>See official results</ExtLink>) : null}{where ? <WhereToVote /> : null}</p></div>); }
export function ElectionNote({ raceId }: { raceId?: string }) { const state = stateConfig(); const status = electionStatus(state); if (!status.over) return <ElectionStatus raceId={raceId} />;
  const winner = raceId ? winnerName(raceId) : null; return (<p className="my-4 p-3 card rounded-card"> <b>Election over.</b> {winner ? `Won: ${winner}.` : RESULTS_VISIBLE ? "Winners marked Won." : null}{" "}
      <ExtLink href={state.results.official.href} icon>See official results</ExtLink></p>); }
export function RaceSection({ race, children }: { race: RaceView; children?: React.ReactNode }) { const href = `/races/${race.raceId}`;
  const action = <ViewAll href={href}>{children ? "Race page" : "View race"}</ViewAll>; return (
    <Section headingId={`${children ? "g" : "h"}-${race.raceId}`} className={children ? "mt-10" : undefined} title={race.title} sub={race.subtitle} action={action}> <RaceCards race={race} /> {children} </Section> ); }
export * from "./Congress";
export * from "./News";
export * from "./LocalGovernment";
export * from "./StateExplorer";
