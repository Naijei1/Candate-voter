import { NavigationLink as Link } from "@/components/ui/TextLink";
import { PartyTag } from "@/components/ui/Guide";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/lib/tv/party";
import { type PersonView, RaceView } from "@/lib/tv/people";
import { isWinner, RESULTS_VISIBLE, winnerName } from "@/lib/tv/results-gate";
import { dayLabel } from "@/lib/format";
import { type ProfileVote } from "@/lib/site/profiles";
import { ExtLink } from "@/components/tv/ExtLink";
import { Section } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { EntityCard } from "@/components/page/EntityCard";
import { CommitteeRoles, CommitteeSourceLine, SocialLinks, SocialSourceLine } from "@/components/tv/Congress";
import { CONGRESS_SOURCE, seatLabel, type Delegation } from "@/lib/congress/officeholders";
import { type CongressMember } from "@/lib/congress/legislators";
import { type FederalRace, FederalRecords } from "@/lib/tv/federal";
import { buttonClass } from "@/components/ui/Button";
import { stateConfig } from "@/lib/states";
import { electionStatus } from "@/lib/tv/election";
import { WHERE_TO_VOTE } from "@/lib/tv/nav";

function winnerFirst(race: Pick<RaceView, "raceId" | "people">): PersonView[] { return [...race.people].sort((a, b) => Number(isWinner(race.raceId, b.name)) - Number(isWinner(race.raceId, a.name))); }

export function RaceCard({ person, race }: { person: PersonView; race: Pick<RaceView, "raceId"> }) {
  const won = isWinner(race.raceId, person.name);
  const src = person.photo?.small ?? person.photo?.src ?? null;
  return (<li className={`crow2 ${person.party.key}${won ? " is-won" : ""}`}>
      <Link className="cr-a [&_>_.ic]:[color:var(--ink-2)]" href={`/candidates/${person.id}`}>
        <span className={`cr-ph relative w-[56px] h-[56px] rounded-[50%] overflow-hidden [background:var(--map-1)] grid [place-items:center] ${src ? "" : "noimg"}`}>{src ? <img src={src} alt="" loading="eager" width={56} height={56} /> : <span className="ini">{initials(person.name)}</span>}</span>
        <span className="cr-t max-w-[100%] flex flex-col items-start gap-[4px] min-w-0">
          <span className="cr-n max-w-[100%] flex flex-wrap items-baseline [gap:0_8px]">
            <span className="cname [@media(max-width:760px)]:[font-size:18px] [overflow-wrap:anywhere] [font:700_22px/1.2_var(--serif)]">{person.name}</span>
            {won ? <span className="won-h inline-flex items-center ml-2 px-2 py-0.5 font-semibold text-(--text) [border:1px_solid_var(--text-muted)]">Won</span> : null}
          </span>
          <PartyTag party={person.party} size="sm" />
        </span>
        <Icon name="right" size="sm" /></Link></li>);
}

export function RaceCards({ race }: { race: RaceView }) { return (<ul className="crows [&_li]:[max-width:none] [list-style:none] p-0 [margin:20px_0_0] grid gap-[8px] grid-cols-[minmax(0,_1fr)]" role="list" aria-label={`Candidates for ${race.title}`}>{winnerFirst(race).map((person) => (<RaceCard key={person.id} person={person} race={race} />))}</ul>); }

function count(n: number): string { return n === 1 ? "1 candidate" : `${n} candidates`; }

export function RaceRow({ race, yours }: { race: RaceView; yours?: boolean }) {
  return (<Link className="rrow grid grid-cols-[48px_1fr_auto_auto_24px] gap-4 items-center [padding:14px_20px] no-underline text-(--ink) min-h-[72px]" href={`/races/${race.raceId}`}>
      <span className="num tabular-nums" aria-hidden="true">{race.office === "senate" ? "S" : race.district === "00" ? "AL" : Number(race.district)}</span>
      <span className="rt"><b>{race.title}</b><span>{count(race.people.length)}</span></span>
      <span className="faces [&_.face]:[width:36px] [&_.face]:[height:36px] inline-flex" aria-hidden="true">
        {race.people.map((person) => (<span className={`face${person.photo ? "" : "noimg"}`} key={person.id}><span className="ini">{initials(person.name)}</span>{person.photo ? <img src={person.photo.small ?? person.photo.src} alt="" loading="lazy" width={48} height={48} /> : null}</span>))}
      </span>
      {yours ? <span className="yours-tag text-[14px] font-bold text-(--on-navy) [background:var(--navy)] [padding:4px_10px] rounded-ui whitespace-nowrap">Your district</span> : <span className="rr-gap" />}
      <Icon name="right" size="sm" /></Link>);
}

export { count as candidateCount };

function voteWord(vote: string): string {
  if (/^(yea|aye|yes)$/i.test(vote)) return "Yes";
  if (/^(nay|no)$/i.test(vote)) return "No";
  if (/not voting/i.test(vote)) return "Did not vote";
  return vote;
}

function shortTitle(title: string): string {
  if (title.length <= 90) return title;
  const cut = title.slice(0, 90);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

function VoteTable({ votes }: { votes: readonly ProfileVote[] }) {
  return (<div className="tscroll overflow-x-auto" role="region" aria-label="House votes" tabIndex={0}>
      <table className="tbl w-full [border-collapse:collapse] text-[16px]">
        <thead><tr><th scope="col">Date</th><th scope="col">Bill</th><th scope="col">Vote</th></tr></thead>
        <tbody>
          {votes.map((vote) => (<tr key={`${vote.roll}-${vote.date}`}>
              <td className="num tabular-nums nowrap whitespace-nowrap">{dayLabel(vote.date)}</td>
              <td><ExtLink href={vote.sourceUrl}>{vote.bill}</ExtLink><span className="vt block text-[16px] text-(--ink-2) leading-[1.4] mt-[2px]" title={vote.title.length >90 ? vote.title : undefined}>{shortTitle(vote.title)}</span></td>
              <td className="nowrap whitespace-nowrap"><b>{voteWord(vote.vote)}</b></td></tr>))}</tbody></table></div>);
}

export function VoteRecord({ votes, first = 4, more = true }: { votes: readonly ProfileVote[]; first?: number; more?: boolean }) {
  const sorted = [...votes].sort((a, b) => b.date.localeCompare(a.date) || b.roll - a.roll);
  const head = sorted.slice(0, first);
  const rest = sorted.slice(first);
  return (<><VoteTable votes={head} />{more && rest.length > 0 ? (<details className="more-v"><summary>Show all {sorted.length} votes</summary><VoteTable votes={rest} /></details>) : null}</>);
}

function partyClass(party: string): string {
  if (/^democrat/i.test(party)) return " dem";
  if (/^republican/i.test(party)) return " rep";
  return "";
}

function Member({ member }: { member: CongressMember }) {
  return (<li className={`dg-m grid flex-col gap-[4px] [padding:16px_0] [border:0] [border-left:4px_solid_var(--line-2)] rounded-none [background:none] grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [column-gap:32px] [row-gap:2px] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none]${partyClass(member.party)}`}>
      <b>{member.name}</b>
      <span>{seatLabel(member)} · {member.party}</span>
      <span className="sm">Term ends {dayLabel(member.termEnd)}</span>
      {member.url ? (<ExtLink className="xl" href={member.url} icon>Official website</ExtLink>) : null}
      <SocialLinks name={member.name} social={member.social} />
      <CommitteeRoles bioguide={member.bioguide} name={member.name} /></li>);
}

export function DelegationList({ delegation, stateName, headingId = "h-dg" }: { delegation: Delegation; stateName: string; headingId?: string }) {
  return (<Section grouped id="delegation" headingId={headingId} title={<>{stateName} in Congress now</>} sub={<>{delegation.senators.length} U.S. Senators and {delegation.representatives.length} U.S. Representatives serving today.</>} >
      <ul className="grid-cols-[repeat(auto-fill,_minmax(min(100%,_260px),_1fr))] gap-3 block [border-top:1px_solid_var(--border)]" role="list">
        {delegation.senators.map((member) => (<Member key={member.bioguide} member={member} />))}
        {delegation.representatives.map((member) => (<Member key={member.bioguide} member={member} />))}
        {delegation.vacantDistricts.map((code) => (<li key={code} className="dg-m grid flex-col gap-[4px] [padding:16px_0] [border:0] [border-left:4px_solid_var(--line-2)] rounded-none [background:none] grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [column-gap:32px] [row-gap:2px] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none]">
            <b>{code === "00" ? "At-large seat" : `District ${Number(code)}`}</b>
            <span>No current member in our records.</span></li>))}
      </ul>
      <SourceFooter>Source:{" "}<ExtLink className="xl" href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>{" "}(public domain), checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}.</SourceFooter>
      <SocialSourceLine />
      <CommitteeSourceLine /></Section>);
}

export function FederalRaceRow({ race }: { race: FederalRace }) {
  return (<EntityCard as="li" href={`/races/${race.raceId}`} title={race.title} badge={<span className="sm">{race.empty ? "No FEC Form 2 filing in our records yet" : `${race.candidates.length} filed with the FEC`}</span>} >
      {race.candidates.length ? (<ul className="flex flex-col gap-[6px] mt-[8px] text-[16px] wrap-anywhere" role="list">
          {race.candidates.map((person) => (<li key={person.id}>{person.fecUrl ? (<ExtLink className="xl" href={person.fecUrl}>{person.name}</ExtLink>) : ( person.name )}{" "}<span className={`text-(--text-muted)${partyClass(person.party)}`}>{person.party}</span>{person.writeIn ? <span className="sm"> · write-in</span> : null}</li>))}
        </ul>) : null}</EntityCard>);
}

export function FederalRaces({ records, stateName, cycle }: { records: FederalRecords; stateName: string; cycle: number }) {
  return (<Section grouped id="races" headingId="h-fr" title={<>{stateName} federal races, {cycle}</>} sub="People who filed FEC Form 2 to run. A filing is not the same as being on the ballot." >
      {records.status === "ok" ? (<>
          <ul className="flex flex-col gap-[0] [border-top:1px_solid_var(--border)]" role="list">{records.races.map((race) => (<FederalRaceRow key={race.raceId} race={race} />))}</ul>
          <SourceFooter>Source:{" "}<ExtLink className="xl" href="https://www.fec.gov/data/" icon>Federal Election Commission (FEC)</ExtLink>{" "}Form 2 filings{records.refreshedAt ? `, refreshed ${dayLabel(records.refreshedAt.slice(0, 10))}` : ""}.</SourceFooter>
        </>) : (<p className="em-soon">The FEC filing records for {stateName} did not load. Try again shortly.</p>)}</Section>);
}

export function WhereToVote({ className = buttonClass({className:"wtv"}) }: { className?: string }) { const info = stateConfig().voterInfo; return (<ExtLink className={className} href={info.href} label={info.label} icon><Icon name="pin" size="sm" />{WHERE_TO_VOTE}</ExtLink>); }

export function ElectionStatus({ raceId, where = false }: { raceId?: string; where?: boolean }) {
  const state = stateConfig();
  const status = electionStatus(state);
  const winner = raceId ? winnerName(raceId) : null;
  return (<div className="estat [&_p]:[margin:0px] [&_p]:[font-size:16px] [&_p]:[line-height:1.45] [&_p]:[max-width:none] grid gap-[4px] [padding:14px_16px] [border-left:4px_solid_var(--navy)] [background:var(--surface)] rounded-card [margin:12px_0] [border-left-color:var(--accent-t)] [border:1px_solid_var(--line)] [border-color:var(--line)] max-w-[none]">
      <p><b>{status.text}</b>{winner ? ` Won: ${winner}.` : status.over && RESULTS_VISIBLE && !raceId ? " Winners are marked “Won.”" : null}</p>
      <p className="estat-l [&_a]:[min-height:44px] [&_a]:inline-flex [&_a]:items-center [&_a]:[gap:6px] flex flex-wrap [gap:4px_20px]">{status.over ? (<ExtLink href={state.results.official.href} icon>See official results</ExtLink>) : null}{where ? <WhereToVote /> : null}</p></div>);
}

export function ElectionNote({ raceId }: { raceId?: string }) {
  const state = stateConfig();
  const status = electionStatus(state);
  if (!status.over) return <ElectionStatus raceId={raceId} />;
  const winner = raceId ? winnerName(raceId) : null;
  return (<p className="enote [&_a]:[white-space:nowrap] [margin:12px_0_0] [padding:10px_14px] [border-left:4px_solid_var(--navy)] [background:var(--surface)] rounded-card text-[16px] leading-[1.5] [border-left-color:#ABB4BE] [border:1px_solid_var(--line)] [border-color:var(--line)] max-w-[none]">
      <b>Election over.</b> {winner ? `Won: ${winner}.` : RESULTS_VISIBLE ? "Winners marked Won." : null}{" "}
      <ExtLink href={state.results.official.href} icon>See official results</ExtLink></p>);
}

export function RaceSection({ race, children }: { race: RaceView; children?: React.ReactNode }) {
  const href = `/races/${race.raceId}`;
  const action = <Link className="viewall" href={href}>{children ? "Race page" : "View race"}<Icon name="right" size="sm" /></Link>;
  return (
    <Section headingId={`${children ? "g" : "h"}-${race.raceId}`} className={children ? "gset [&_.crows]:mt-0 mt-10" : undefined}
      title={race.title} sub={race.subtitle} action={action}>
      <RaceCards race={race} />
      {children}
    </Section>
  );
}
