import { NavigationLink as Link } from "@/components/ui/TextLink"; import { Face, PartyTag, WonTag } from "@/components/ui/Guide"; import { Icon } from "@/components/ui/Icon";
import { WHERE_TO_VOTE } from "@/lib/tv/nav"; import { isWinner, RESULTS_VISIBLE, winnerName } from "@/lib/site/ky";
import { type PersonView, RaceView, type FederalRace, FederalRecords, electionStatus } from "@/lib/tv/view"; import { dayLabel } from "@/lib/format"; import { type ProfileVote } from "@/lib/site/ky";
import { ExtLink } from "@/components/tv/ExtLink"; import { Section } from "@/components/page/Section"; import { SourceFooter } from "@/components/page/SourceFooter";
import { EntityCard } from "@/components/page/EntityCard"; import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine } from "@/components/tv/Congress";
import { CONGRESS_SOURCE, seatLabel, type Delegation, type CongressMember } from "@/lib/congress/index"; import { buttonClass } from "@/components/ui/Button"; import { stateConfig } from "@/lib/states";
function winnerFirst(race: Pick<RaceView, "raceId" | "people">): PersonView[] { return [...race.people].sort((a, b) => Number(isWinner(race.raceId, b.name)) - Number(isWinner(race.raceId, a.name))); }
export function RaceCard({ person, race }: { person: PersonView; race: Pick<RaceView, "raceId"> }) { return <li><Link className="card flex items-center gap-2 sm:gap-4" href={`/candidates/${person.id}`}>
    <Face person={person} size="lg" eager /><span className="grid gap-2 justify-items-start grow"> <span className="flex flex-wrap items-center gap-2"><b>{person.name}</b>
    {isWinner(race.raceId, person.name) && <WonTag />}</span><PartyTag party={person.party} size="sm" /></span><Icon name="right" size="sm" /></Link></li>; }
export function RaceCards({ race }: { race: RaceView }) { return (<ul className="p-0 my-4 grid gap-2 md:grid-cols-2" role="list" aria-label={`Candidates for ${race.title}`}>{winnerFirst(race).map((person) => (<RaceCard key={person.id} person={person} race={race} />))}</ul>); }
function count(n: number): string { return n === 1 ? "1 candidate" : `${n} candidates`; }
export function RaceRow({ race, yours }: { race: RaceView; yours?: boolean }) { return <Link className="flex flex-wrap gap-4 items-center py-4" href={`/races/${race.raceId}`}>
    <span className="grow"><b>{race.title}</b><span className="block muted">{count(race.people.length)}</span></span>
    <span className="flex flex-wrap gap-1" aria-hidden="true">{race.people.map(person => <Face key={person.id} person={person} />)}</span> {yours && <b>Your district</b>}<Icon name="right" size="sm" /></Link>; }
export { count as candidateCount };
function voteWord(vote: string): string { if (/^(yea|aye|yes)$/i.test(vote)) return "Yes"; if (/^(nay|no)$/i.test(vote)) return "No"; if (/not voting/i.test(vote)) return "Did not vote"; return vote; }
function shortTitle(title: string): string { if (title.length <= 90) return title; const cut = title.slice(0, 90); return `${cut.slice(0, cut.lastIndexOf(" "))}…`; }
function VoteTable({ votes }: { votes: readonly ProfileVote[] }) { return (<div className="overflow-x-auto" role="region" aria-label="House votes" tabIndex={0}> <table className="tbl w-full">
        <thead><tr><th scope="col">Date</th><th scope="col">Bill</th><th scope="col">Vote</th></tr></thead><tbody>{votes.map((vote) => (<tr key={`${vote.roll}-${vote.date}`}>
              <td className="num tabular-nums whitespace-nowrap">{dayLabel(vote.date)}</td>
              <td><ExtLink href={vote.sourceUrl}>{vote.bill}</ExtLink><span className="block muted mt-1" title={vote.title.length >90 ? vote.title : undefined}>{shortTitle(vote.title)}</span></td>
              <td className="whitespace-nowrap"><b>{voteWord(vote.vote)}</b></td></tr>))}</tbody></table></div>); }
export function VoteRecord({ votes, first = 4, more = true }: { votes: readonly ProfileVote[]; first?: number; more?: boolean }) { const sorted = [...votes].sort((a, b) => b.date.localeCompare(a.date) || b.roll - a.roll);
  const head = sorted.slice(0, first); const rest = sorted.slice(first);
  return (<><VoteTable votes={head} />{more && rest.length > 0 ? (<details><summary>Show all {sorted.length} votes</summary><VoteTable votes={rest} /></details>) : null}</>); }
function partyClass(party: string): string { if (/^democrat/i.test(party)) return " dem"; if (/^republican/i.test(party)) return " rep"; return ""; }
function Member({ member }: { member: CongressMember }) { return (<li className={`grid gap-2 sm:grid-cols-2${partyClass(member.party)}`}> <b>{member.name}</b> <span>{seatLabel(member)} · {member.party}</span>
      <span className="sm">Term ends {dayLabel(member.termEnd)}</span> {member.url ? (<ExtLink href={member.url} icon>Official website</ExtLink>) : null} <SocialLinks name={member.name} social={member.social} />
      <CommitteeRoles bioguide={member.bioguide} name={member.name} /></li>); }
export function DelegationList({ delegation, stateName, headingId = "h-dg" }: { delegation: Delegation; stateName: string; headingId?: string }) {
  return (<Section grouped id="delegation" headingId={headingId} title={<>{stateName} in Congress now</>} sub={<>{delegation.senators.length} U.S. Senators and {delegation.representatives.length} U.S. Representatives serving today.</>} >
      <ul className="ruled-l" role="list"> {delegation.senators.map((member) => (<Member key={member.bioguide} member={member} />))}
        {delegation.representatives.map((member) => (<Member key={member.bioguide} member={member} />))} {delegation.vacantDistricts.map((code) => (<li key={code} className="grid gap-2 sm:grid-cols-2">
            <b>{code === "00" ? "At-large seat" : `District ${Number(code)}`}</b> <span>No current member in our records.</span></li>))} </ul>
      <SourceFooter>Source:{" "}<ExtLink href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>{" "}(public domain), checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}.</SourceFooter>
      <SocialSourceLine /> <CommitteeSourceLine /></Section>); }
export function FederalRaceRow({ race }: { race: FederalRace }) {
  return (<EntityCard as="li" href={`/races/${race.raceId}`} title={race.title} badge={<span className="sm">{race.empty ? "No FEC Form 2 filing in our records yet" : `${race.candidates.length} filed with the FEC`}</span>} >
      {race.candidates.length ? (<ul className="flex flex-col gap-2 mt-2" role="list">
          {race.candidates.map((person) => (<li key={person.id}>{person.fecUrl ? (<ExtLink href={person.fecUrl}>{person.name}</ExtLink>) : ( person.name )}{" "}<span className={`muted${partyClass(person.party)}`}>{person.party}</span>{person.writeIn ? <span className="sm"> · write-in</span> : null}</li>))}
        </ul>) : null}</EntityCard>); }
export function FederalRaces({ records, stateName, cycle }: { records: FederalRecords; stateName: string; cycle: number }) {
  return (<Section grouped id="races" headingId="h-fr" title={<>{stateName} federal races, {cycle}</>} sub="People who filed FEC Form 2 to run. A filing is not the same as being on the ballot." >
      {records.status === "ok" ? (<> <ul className="flex flex-col" role="list">{records.races.map((race) => (<FederalRaceRow key={race.raceId} race={race} />))}</ul>
          <SourceFooter>Source:{" "}<ExtLink href="https://www.fec.gov/data/" icon>Federal Election Commission (FEC)</ExtLink>{" "}Form 2 filings{records.refreshedAt ? `, refreshed ${dayLabel(records.refreshedAt.slice(0, 10))}` : ""}.</SourceFooter>
        </>) : (<p>The FEC filing records for {stateName} did not load. Try again shortly.</p>)}</Section>); }
export function WhereToVote({ className = buttonClass({}) }: { className?: string }) { const info = stateConfig().voterInfo; return (<ExtLink className={className} href={info.href} label={info.label} icon><Icon name="pin" size="sm" />{WHERE_TO_VOTE}</ExtLink>); }
export function ElectionStatus({ raceId, where = false }: { raceId?: string; where?: boolean }) { const state = stateConfig(); const status = electionStatus(state); const winner = raceId ? winnerName(raceId) : null;
  return (<div className="grid gap-1 p-3 card rounded-card my-4"> <p><b>{status.text}</b>{winner ? ` Won: ${winner}.` : status.over && RESULTS_VISIBLE && !raceId ? " Winners are marked “Won.”" : null}</p>
      <p className="flex flex-wrap gap-3">{status.over ? (<ExtLink href={state.results.official.href} icon>See official results</ExtLink>) : null}{where ? <WhereToVote /> : null}</p></div>); }
export function ElectionNote({ raceId }: { raceId?: string }) { const state = stateConfig(); const status = electionStatus(state); if (!status.over) return <ElectionStatus raceId={raceId} />;
  const winner = raceId ? winnerName(raceId) : null; return (<p className="my-4 p-3 card rounded-card"> <b>Election over.</b> {winner ? `Won: ${winner}.` : RESULTS_VISIBLE ? "Winners marked Won." : null}{" "}
      <ExtLink href={state.results.official.href} icon>See official results</ExtLink></p>); }
export function RaceSection({ race, children }: { race: RaceView; children?: React.ReactNode }) { const href = `/races/${race.raceId}`;
  const action = <Link className="viewall" href={href}>{children ? "Race page" : "View race"}<Icon name="right" size="sm" /></Link>; return (
    <Section headingId={`${children ? "g" : "h"}-${race.raceId}`} className={children ? "mt-10" : undefined} title={race.title} sub={race.subtitle} action={action}> <RaceCards race={race} /> {children} </Section> ); }
