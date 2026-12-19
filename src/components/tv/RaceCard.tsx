import { ViewAll, Disclosure } from "@/components/blocks";

import { NavigationLink as Link, Face, PartyTag, WonTag, Icon, Button, Input, Select } from "@/components/ui";
import { isWinner, RESULTS_VISIBLE, winnerName, type PersonView, RaceView, type FederalRace, FederalRecords, electionStatus, type ProfileVote, feedLean, type FeedItem } from "@/lib/view";
import { dayLabel, stateConfig, type NewsSource, StateNewsDirectory, usageLine, statePath, hasFullGuide, enabledStates, type StateCode, withBasePath } from "@/lib/model";
import { ExtLink } from "@/components/tv/ExtLink";
import { Section, SourceFooter, EntityCard, WhereToVote } from "@/components/layout";
import { CONGRESS_SOURCE, seatLabel, type Delegation, type CongressMember, assignmentsFor, COMMITTEE_SOURCE, type MemberAssignment, INCOMING, INCOMING_HEADING, MEMBERS_ELECT_HEADING, incomingCounts, incomingPhase, incomingSeatLabel, incomingSource, incomingStatusLabel, type IncomingDelegation, type IncomingSeat, socialLabel, socialLinks, DIRECTORY_AS_OF, DIRECTORY_CENSUS_URL, GOVERNMENT_TYPES, countByType, governmentSummary, loadGovernments } from "@/lib/officials";
import { StatesMap, type StateRow } from "@/components/tv/maps";
import { stateRegions } from "@/lib/geo";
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
function voteWord(vote: string): string { if (/^(yea|aye|yes)$/i.test(vote)) return "Yes"; if (/^(nay|no)$/i.test(vote)) return "No"; if (/not voting/i.test(vote)) return "Did not vote"; return vote; }
function shortTitle(title: string): string { if (title.length <= 90) return title; const cut = title.slice(0, 90); return `${cut.slice(0, cut.lastIndexOf(" "))}…`; }
function VoteTable({ votes }: { votes: readonly ProfileVote[] }) { return (<div className="overflow-x-auto" role="region" aria-label="House votes" tabIndex={0}> <table className="tbl w-full">
        <thead><tr><th scope="col">Date</th><th scope="col">Bill</th><th scope="col">Vote</th></tr></thead><tbody>{votes.map((vote) => (<tr key={`${vote.roll}-${vote.date}`}>
              <td className="num tabular-nums whitespace-nowrap">{dayLabel(vote.date)}</td>
              <td><ExtLink href={vote.sourceUrl}>{vote.bill}</ExtLink><span className="block muted mt-1" title={vote.title.length >90 ? vote.title : undefined}>{shortTitle(vote.title)}</span></td>
              <td className="whitespace-nowrap"><b>{voteWord(vote.vote)}</b></td></tr>))}</tbody></table></div>); }
export function VoteRecord({ votes, first = 4, more = true }: { votes: readonly ProfileVote[]; first?: number; more?: boolean }) { const sorted = [...votes].sort((a, b) => b.date.localeCompare(a.date) || b.roll - a.roll);
  const head = sorted.slice(0, first); const rest = sorted.slice(first);
  return (<><VoteTable votes={head} />{more && rest.length > 0 ? (<Disclosure label={<>Show all {sorted.length} votes</>}><VoteTable votes={rest} /></Disclosure>) : null}</>); }
function Member({ member }: { member: CongressMember }) { return (<li className={`grid gap-2 sm:grid-cols-2${partyClass(member.party)}`}> <b>{member.name}</b> <span>{seatLabel(member)} · {member.party}</span>
      <span className="sm">Term ends {dayLabel(member.termEnd)}</span> {member.url ? (<ExtLink href={member.url} icon>Official website</ExtLink>) : null} <SocialLinks name={member.name} social={member.social} />
      <CommitteeRoles bioguide={member.bioguide} name={member.name} /></li>); }
export function DelegationList({ delegation, stateName, headingId = "h-dg" }: { delegation: Delegation; stateName: string; headingId?: string }) {
  return (<Section grouped id="delegation" headingId={headingId} title={<>{stateName} in Congress now</>} sub={<>{delegation.senators.length} U.S. Senators and {delegation.representatives.length} U.S. Representatives serving today.</>} >
      <ul className="ruled-l" role="list"> {delegation.senators.map((member) => (<Member key={member.bioguide} member={member} />))}
        {delegation.representatives.map((member) => (<Member key={member.bioguide} member={member} />))} {delegation.vacantDistricts.map((code) => (<li key={code} className="grid gap-2 sm:grid-cols-2">
            <b>{code === "00" ? "At-large seat" : `District ${Number(code)}`}</b> <span>No current member in our records.</span></li>))} </ul>
      <SourceFooter source><ExtLink href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>{" "}(public domain), checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}.</SourceFooter>
      <SocialSourceLine /> <CommitteeSourceLine /></Section>); }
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
function partyClass(party: string | null): string { if (party && /^democrat/i.test(party)) return " dem"; if (party && /^republican/i.test(party)) return " rep"; return ""; }
export function SocialLinks({ name, social }: { name: string; social: CongressMember["social"] | undefined }) { const links = socialLinks(social); if (links.length === 0) return null;
  return (<ul className="flex flex-wrap mt-2 gap-3" role="list" aria-label={`Official social media accounts for ${name}`}> {links.map((link) => (<li key={link.platform}>
          <ExtLink className="inline-flex items-center justify-center min-w-0 min-h-11 p-0 rounded-none font-normal underline" href={link.href} label={socialLabel(name, link)}>{link.network}</ExtLink></li>))}</ul>); }
function roleText(item: MemberAssignment): string { return item.subcommittee ? `${item.committee}: ${item.subcommittee} Subcommittee` : item.committee; }
export function CommitteeRoles({ bioguide, name }: { bioguide: string; name: string }) { const items = assignmentsFor(bioguide); if (items.length === 0) return null;
  const leads = items.filter((item) => item.role && item.role !== "Ex Officio"); return (<div className="mt-2 muted">
      {leads.length ? (<ul className="flex flex-col gap-1 mb-1" role="list" aria-label={`Leadership roles for ${name}`}>{leads.map((item) => (<li key={item.id}><b>{item.role}</b> {roleText(item)}</li>))}</ul>) : null}
      <Disclosure label={<>Committees and subcommittees ({items.length})<span className="sr"> for {name}</span></>}>
        <ul role="list">{items.map((item) => (<li key={item.id}>{roleText(item)}{item.role ? <span className="font-semibold"> · {item.role}</span> : null}</li>))}</ul></Disclosure></div>); }
export function CommitteeSourceLine() { return (<SourceFooter> Committees: {COMMITTEE_SOURCE.congress}th Congress assignments from{" "} <ExtLink href={COMMITTEE_SOURCE.href} icon>{COMMITTEE_SOURCE.name}</ExtLink>{" "}
      (public domain), checked {dayLabel(COMMITTEE_SOURCE.retrievedAt.slice(0, 10))}. The {INCOMING.congress}th Congress sets its own assignments after it convenes.</SourceFooter>); }
export function SocialSourceLine() { return (<SourceFooter>Social media: official accounts listed in{" "}<ExtLink href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>, checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}. Only accounts that dataset lists are linked.</SourceFooter>); }
function IncomingCard({ seat }: { seat: IncomingSeat }) { const pending = seat.status === "pending";
  const kind = seat.kind === "new" ? "New member" : seat.kind === "reelected" ? "Re-elected" : seat.kind === "continuing" ? "Term not up in 2026" : null;
  return (<li className={`grid gap-2 sm:grid-cols-2${partyClass(seat.party)}`}> <b>{pending ? incomingSeatLabel(seat) : seat.name}</b>
      {pending ? null : (<span>{incomingSeatLabel(seat)} · {seat.party ?? "Party not listed"}</span>)}
      <span className={`font-semibold ${seat.status}`}>{incomingStatusLabel(seat)}{kind && !pending ? ` · ${kind}` : ""}{seat.status === "certified" && seat.certifiedOn ? ` · ${dayLabel(seat.certifiedOn)}` : ""}</span>
      {seat.note ? <span className="sm">{seat.note}</span> : null}</li>); }
function IncomingGroup({ id, title, seats, note }: { id: string; title: string; seats: IncomingSeat[]; note?: string }) { if (seats.length === 0) return null; return (<div className="mt-6">
      <h3 id={id} className="font-semibold mb-2">{title}</h3> {note ? <p className="sec-sub">{note}</p> : null} <ul className="ruled-l" role="list" aria-labelledby={id}>
        {seats.map((seat) => (<IncomingCard key={`${seat.office}-${seat.senateClass ?? ""}-${seat.district ?? ""}-${seat.state}`} seat={seat} />))}</ul></div>); }
function SourceList({ ids }: { ids: string[] }) { const sources = ids.flatMap((id) => { const source = incomingSource(id); return source ? [source] : []; }); if (sources.length === 0) return null; return (<SourceFooter>
      Source:{" "} {sources.map((source, index) => (<span key={source.id}>{index ? "; " : ""}{source.url ? (<ExtLink href={source.url} icon>{source.name}</ExtLink>) : ( source.name )}</span>))}
      .{sources.some((source) => source.id === "luke-sheet") ? " Members-elect stay unofficial until their state certifies. Seats not yet decided say “Result pending”." : ""}</SourceFooter>); }
export function IncomingList({ delegation, stateName, headingId = "h-inc", now = new Date(), }: { delegation: IncomingDelegation; stateName: string; headingId?: string; now?: Date; }) { const phase = incomingPhase(now);
  if (phase.phase === "handed-over") return null; const seats = [...delegation.senators, ...delegation.representatives]; const certified = seats.filter((seat) => seat.status === "certified");
  const unofficial = seats.filter((seat) => seat.status === "unofficial"); const continuing = seats.filter((seat) => seat.status === "continuing"); const pending = seats.filter((seat) => seat.status === "pending");
  const heading = phase.phase === "incoming" ? INCOMING_HEADING : "Incoming Congress (took office Jan 3, 2027)"; const used = [...new Set(seats.map((seat) => seat.source))]; return (<Section
      grouped id="incoming" headingId={headingId} title={heading} sub={<>{phase.phase === "incoming"
              ? `Who will hold ${stateName}’s ${delegation.senators.length} Senate and ${delegation.representatives.length} House seats in the ${INCOMING.congress}th Congress.`
              : `The ${INCOMING.congress}th Congress has convened. Our member list updates every Monday and will replace this section.`}</>}>
      <IncomingGroup id={`${headingId}-c`} title="Certified results" seats={certified} /> <IncomingGroup id={`${headingId}-u`} title={MEMBERS_ELECT_HEADING} seats={unofficial} />
      <IncomingGroup id={`${headingId}-k`} title="Senators whose terms continue" seats={continuing} /> <IncomingGroup id={`${headingId}-p`} title="Result pending" seats={pending} />
      <SourceList ids={used} /></Section>); }
export function IncomingElsewhere({ now = new Date() }: { now?: Date }) { if (incomingPhase(now).phase === "handed-over") return null; const counts = incomingCounts(); return (<Section
      grouped headingId="h-inc-all" title="Incoming Congress in every state" subId="incoming-summary" sub={<>{counts.total} seats in the 50 states: {counts.certified} certified, {counts.unofficial} members-elect (unofficial until certified), {counts.continuing} senators whose terms continue, {counts.pending} with the result pending.
            {INCOMING.delegatesLeftOut.length ? ` The ${INCOMING.delegatesLeftOut.length} delegates for D.C. and the territories are not covered.` : ""}</>}>
      <StatePick to="incoming" label="State" id="state-pick-incoming" /></Section>); }
function rating(item: NewsSource): string { return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; "); }
function SourceCard({ item }: { item: NewsSource }) { return (<li className={`grid gap-2 p-3 rounded-card card ${item.side}`}>
      <h4 className="font-semibold">{item.site ? <ExtLink href={item.site} icon>{item.name}</ExtLink> : item.name}</h4>
      <p className={`inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted ${item.side}`}>{rating(item)}</p> <p>{item.beat}</p> <p className="muted">
        <span className={`inline-flex items-center min-h-6 p-3 mr-2 font-semibold ${item.feed ? "live" : ""}`}>{item.feed ? "Live headlines" : item.rights.kind === "commercial-prohibited" ? "Link only" : "Link out"}</span>
        {usageLine(item)} </p> <p className="muted">Reuse terms: {item.rights.label}{item.termsUrl ? (<>{" · "}<ExtLink href={item.termsUrl}>Read the terms</ExtLink></>) : null}</p></li>); }
export function NewsSources({ directory }: { directory: StateNewsDirectory }) { return (
  <Section id="sources" title={directory.name + " news sources"} sub={`${directory.mix.liberal} liberal and ${directory.mix.conservative} conservative outlets.`}>
    {(["liberal", "conservative"] as const).map(side => <div key={side}>
      <h3 className="capitalize">{side}</h3><ul>{directory.sources.filter(item => item.side === side).map(item => <SourceCard key={item.id} item={item} />)}</ul>
    </div>)}
    <SourceFooter summary="Lean key">Ratings come from Media Bias/Fact Check (MBFC) and AllSides. “Perspective” uses the outlet’s stated mission.</SourceFooter>
  </Section>); }
export function NewsList({ items, big }: { items: FeedItem[]; big?: boolean; images?: boolean }) {
  return <ul className={big ? "grid gap-5 md:grid-cols-2" : "ruled-l"}>{items.map(item =>
    <li key={item.url}><ExtLink href={item.url} icon>{item.title}</ExtLink><p className="muted">{item.source} · {feedLean(item).label}</p></li>)}</ul>; }
const number = new Intl.NumberFormat("en-US");
export function GovernmentSourceLine() {
  return (<SourceFooter source><ExtLink href={DIRECTORY_CENSUS_URL} icon>U.S. Census Bureau, Government Units Listing</ExtLink>, as of {dayLabel(DIRECTORY_AS_OF)} (public domain). Websites are as governments reported them to the Census and may have changed.</SourceFooter>); }
export function LocalGovernmentsSection({ code, stateName, headingId, headingLevel }: { code: string; stateName: string; headingId?: string; headingLevel?: number; }) {
  const summary = governmentSummary(code), Heading = headingLevel === 3 ? "h3" : "h2";
  return <section className="sec"><Heading id={headingId}>Local governments</Heading>
    {summary ? <ul>{summary.byType.map(row => <li key={row.id}>{row.plural} · {number.format(row.count)}</li>)}</ul>
      : <p>The government directory for {stateName} is missing from our records.</p>}
    <GovernmentSourceLine /></section>; }
export async function CountyGovernmentsSection({ code, countyName }: { code: string; countyName: string; stateName: string }) {
  const state = await loadGovernments(code); const county = state?.file.counties.find(name => name === countyName || name === countyName + " County");
  if (!county || !state) return null;
  const counts = countByType(state, { county });
  return <Section title={"Local governments in " + county}><ul>{GOVERNMENT_TYPES.map(row => <li key={row.id}>{row.plural} · {counts[row.id]}</li>)}</ul><GovernmentSourceLine /></Section>; }
export function stateRows(): StateRow[] {
  return enabledStates().map(state => ({ code: state.code, name: state.name, href: statePath(state), covered: hasFullGuide(state), houseDistricts: state.houseDistricts })); }
export function StateExplorer({ id, note }: { id: string; big?: boolean; note?: React.ReactNode; }) { return <><StatesMap id={id} rows={stateRows()} map={stateRegions()} />{note}</>; }
export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";
export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state" }: { to: StateSection; current?: StateCode; id?: string; label?: string; }) {
  const options = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en")).map((state) => ({ value: state.code, label: state.name }));
  return (<form className="flex flex-wrap items-end gap-3 my-4" action={withBasePath("/states/go")} method="get"> <Input label="Destination" type="hidden" name="to" value={to} />
    <div className="field"><Select label={label} id={id} name="state" defaultValue={current ?? options[0]?.value} options={options} /></div> <Button variant="primary" type="submit">Open state</Button></form>); }
