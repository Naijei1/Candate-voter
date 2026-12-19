import { Section } from "@/components/page/Section"; import { SourceFooter } from "@/components/page/SourceFooter"; import { ExtLink } from "@/components/tv/ExtLink";
import { assignmentsFor, COMMITTEE_SOURCE, type MemberAssignment, INCOMING, INCOMING_HEADING, MEMBERS_ELECT_HEADING, incomingCounts, incomingPhase, incomingSeatLabel, incomingSource, incomingStatusLabel, type IncomingDelegation, type IncomingSeat, type CongressMember, socialLabel, socialLinks, CONGRESS_SOURCE } from "@/lib/congress/index";
import { StatePick } from "@/components/tv/StateExplorer"; import { dayLabel } from "@/lib/format"; import { type NewsSource, StateNewsDirectory, usageLine } from "@/lib/news/sources";
import { type FeedItem } from "@/lib/tv/view"; import { NewsImg } from "@/components/tv/client/NewsFeed";
function partyClass(party: string | null): string { if (party && /^democrat/i.test(party)) return " dem"; if (party && /^republican/i.test(party)) return " rep"; return ""; }
export function SocialLinks({ name, social }: { name: string; social: CongressMember["social"] | undefined }) { const links = socialLinks(social); if (links.length === 0) return null;
  return (<ul className="flex flex-wrap mt-2 gap-3" role="list" aria-label={`Official social media accounts for ${name}`}> {links.map((link) => (<li key={link.platform}>
          <ExtLink className="inline-flex items-center justify-center min-w-0 min-h-11 p-0 rounded-none font-normal underline" href={link.href} label={socialLabel(name, link)}>{link.network}</ExtLink></li>))}</ul>); }
function roleText(item: MemberAssignment): string { return item.subcommittee ? `${item.committee}: ${item.subcommittee} Subcommittee` : item.committee; }
export function CommitteeRoles({ bioguide, name }: { bioguide: string; name: string }) { const items = assignmentsFor(bioguide); if (items.length === 0) return null;
  const leads = items.filter((item) => item.role && item.role !== "Ex Officio"); return (<div className="mt-2 muted">
      {leads.length ? (<ul className="flex flex-col gap-1 mb-1" role="list" aria-label={`Leadership roles for ${name}`}>{leads.map((item) => (<li key={item.id}><b>{item.role}</b> {roleText(item)}</li>))}</ul>) : null}
      <details> <summary>Committees and subcommittees ({items.length})<span className="sr"> for {name}</span></summary>
        <ul role="list">{items.map((item) => (<li key={item.id}>{roleText(item)}{item.role ? <span className="font-semibold"> · {item.role}</span> : null}</li>))}</ul></details></div>); }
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
export function NewsSources({ directory }: { directory: StateNewsDirectory }) { const liberal = directory.sources.filter((item) => item.side === "liberal");
  const conservative = directory.sources.filter((item) => item.side === "conservative"); return (<section className="sec mt-16" id="sources" aria-labelledby="h-ns">
      <div className="sec-head"><div><h2 id="h-ns" className="sec-t">{directory.name} news sources</h2><p className="sec-sub">{directory.mix.liberal} liberal and {directory.mix.conservative} conservative outlets, side by side. We show headlines and links, never their articles.</p></div></div>
      <div className="flex gap-1 h-2 mb-5" aria-hidden="true"><i style={{ flexGrow: directory.mix.liberal }} /><i style={{ flexGrow: directory.mix.conservative }} /></div> <div className="grid gap-5">
        <div><h3 className="flex items-center gap-2 mb-3 muted"><span className={leanClasses}>Liberal</span> {liberal.length} outlets</h3><ul role="list">{liberal.map((item) => (<SourceCard key={item.id} item={item} />))}</ul></div>
        <div> <h3 className="flex items-center gap-2 mb-3 muted"> <span className="inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted">Conservative</span> {conservative.length} outlets </h3>
          <ul role="list">{conservative.map((item) => (<SourceCard key={item.id} item={item} />))}</ul></div> </div> <SourceFooter open summary="Lean key" className="srcd mt-5"> <dl> <div>
            <dt><span className={leanClasses}>Liberal</span> <span className="inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted">Conservative</span></dt> <dd>The outlet’s political lean. </dd>
          </div> <div><dt>MBFC</dt><dd>Rated by Media Bias/Fact Check.</dd></div> <div><dt>AllSides</dt><dd>Rated by AllSides Media Bias Ratings.</dd></div>
          <div><dt>“Perspective”</dt><dd>Not rated by either. The label comes from the outlet’s own stated mission.</dd></div> <div>
            <dt><span className="inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted">Official statement</span></dt>
            <dd>From a candidate’s or officeholder’s own office. No lean label.</dd></div></dl></SourceFooter></section>); }
const leanClasses = "inline-flex items-center min-h-6 p-0 rounded-none font-semibold muted";
function NewsRow({ item, images = false }: { item: FeedItem; images?: boolean }) {
  return (<li className="flex flex-col gap-3 py-4 items-start" data-cats={item.cats.join(" ")} data-races={item.races.map((race) => race.raceId).join(" ")} data-kind={item.kind}>
      <time dateTime={item.date}>{dayLabel(item.date)}</time> <div className="grid gap-3"> <span className="flex flex-wrap gap-3 items-center">
          <span className={`inline-block font-bold rounded-ui p-3 ${item.kind}`}>{item.kindLabel}</span>
          {item.races.length > 0 ? <span className="muted">{item.races.map((race) => race.short).join(", ")}</span> : null} </span>
        <ExtLink className="font-semibold no-underline" href={item.url} icon>{item.title}</ExtLink> <p className="flex flex-wrap gap-3 muted"><span>{item.source}</span></p> </div>
      {images && item.image ? <NewsImg src={item.image.url} /> : null}</li>); }
export function NewsList({ items, big, images }: { items: FeedItem[]; big?: boolean; images?: boolean }) { return (<ul className={big ? "grid gap-5 md:grid-cols-2" : "ruled-l"}>{items.map((item) => (<NewsRow key={item.url} item={item} images={images} />))}</ul>); }
