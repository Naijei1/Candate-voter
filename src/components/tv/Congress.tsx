import { Section } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { ExtLink } from "@/components/tv/ExtLink";
import { assignmentsFor, COMMITTEE_SOURCE, type MemberAssignment } from "@/lib/congress/committees";
import { INCOMING, INCOMING_HEADING, MEMBERS_ELECT_HEADING, incomingCounts, incomingPhase, incomingSeatLabel, incomingSource, incomingStatusLabel, type IncomingDelegation, type IncomingSeat } from "@/lib/congress/incoming";
import { type CongressMember } from "@/lib/congress/legislators";
import { socialLabel, socialLinks } from "@/lib/congress/social";
import { CONGRESS_SOURCE } from "@/lib/congress/officeholders";
import { StatePick } from "@/components/tv/StateExplorer";
import { dayLabel } from "@/lib/format";
import { type NewsSource, StateNewsDirectory, usageLine } from "@/lib/news/sources";
import { type FeedItem } from "@/lib/tv/news";
import { NewsImg } from "@/components/tv/client/NewsFeed";

function partyClass(party: string | null): string {
  if (party && /^democrat/i.test(party)) return " dem";
  if (party && /^republican/i.test(party)) return " rep";
  return "";
}

export function SocialLinks({ name, social }: { name: string; social: CongressMember["social"] | undefined }) {
  const links = socialLinks(social);
  if (links.length === 0) return null;
  return (<ul className="soc flex flex-wrap mt-[8px] [gap:0_16px]" role="list" aria-label={`Official social media accounts for ${name}`}>
      {links.map((link) => (<li key={link.platform}>
          <ExtLink className="soc-l inline-flex items-center justify-center min-w-0 min-h-[44px] p-0 [border:0] rounded-none text-(--link) text-[16px] font-normal underline [background:none] [text-underline-offset:3px]" href={link.href} label={socialLabel(name, link)}>{link.network}</ExtLink></li>))}</ul>);
}

function roleText(item: MemberAssignment): string { return item.subcommittee ? `${item.committee}: ${item.subcommittee} Subcommittee` : item.committee; }

export function CommitteeRoles({ bioguide, name }: { bioguide: string; name: string }) {
  const items = assignmentsFor(bioguide);
  if (items.length === 0) return null;
  const leads = items.filter((item) => item.role && item.role !== "Ex Officio");
  return (<div className="cm mt-[8px] text-[16px] text-(--text-muted)">
      {leads.length ? (<ul className="cm-lead [&_b]:[color:var(--text)] flex flex-col gap-[4px] mb-[4px] wrap-anywhere" role="list" aria-label={`Leadership roles for ${name}`}>{leads.map((item) => (<li key={item.id}><b>{item.role}</b> {roleText(item)}</li>))}</ul>) : null}
      <details>
        <summary>Committees and subcommittees ({items.length})<span className="sr"> for {name}</span></summary>
        <ul role="list">{items.map((item) => (<li key={item.id}>{roleText(item)}{item.role ? <span className="cm-r text-(--text) font-semibold"> · {item.role}</span> : null}</li>))}</ul></details></div>);
}

export function CommitteeSourceLine() {
  return (<SourceFooter>
      Committees: {COMMITTEE_SOURCE.congress}th Congress assignments from{" "}
      <ExtLink className="xl" href={COMMITTEE_SOURCE.href} icon>{COMMITTEE_SOURCE.name}</ExtLink>{" "}
      (public domain), checked {dayLabel(COMMITTEE_SOURCE.retrievedAt.slice(0, 10))}. The {INCOMING.congress}th Congress sets its own assignments after it convenes.</SourceFooter>);
}

export function SocialSourceLine() { return (<SourceFooter>Social media: official accounts listed in{" "}<ExtLink className="xl" href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>, checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}. Only accounts that dataset lists are linked.</SourceFooter>); }

function IncomingCard({ seat }: { seat: IncomingSeat }) {
  const pending = seat.status === "pending";
  const kind = seat.kind === "new" ? "New member" : seat.kind === "reelected" ? "Re-elected" : seat.kind === "continuing" ? "Term not up in 2026" : null;
  return (<li className={`dg-m grid flex-col gap-[4px] [padding:16px_0] [border:0] [border-left:4px_solid_var(--line-2)] rounded-none [background:none] grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [column-gap:32px] [row-gap:2px] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none]${partyClass(seat.party)}`}>
      <b>{pending ? incomingSeatLabel(seat) : seat.name}</b>
      {pending ? null : (<span>{incomingSeatLabel(seat)} · {seat.party ?? "Party not listed"}</span>)}
      <span className={`inc-s font-semibold ${seat.status}`}>{incomingStatusLabel(seat)}{kind && !pending ? ` · ${kind}` : ""}{seat.status === "certified" && seat.certifiedOn ? ` · ${dayLabel(seat.certifiedOn)}` : ""}</span>
      {seat.note ? <span className="sm">{seat.note}</span> : null}</li>);
}

function IncomingGroup({ id, title, seats, note }: { id: string; title: string; seats: IncomingSeat[]; note?: string }) {
  if (seats.length === 0) return null;
  return (<div className="mt-[24px]">
      <h3 id={id} className="[font:700_18px/1.3_var(--serif)] mb-[8px]">{title}</h3>
      {note ? <p className="sec-sub">{note}</p> : null}
      <ul className="grid-cols-[repeat(auto-fill,_minmax(min(100%,_260px),_1fr))] gap-3 block [border-top:1px_solid_var(--border)]" role="list" aria-labelledby={id}>
        {seats.map((seat) => (<IncomingCard key={`${seat.office}-${seat.senateClass ?? ""}-${seat.district ?? ""}-${seat.state}`} seat={seat} />))}</ul></div>);
}

function SourceList({ ids }: { ids: string[] }) {
  const sources = ids.flatMap((id) => { const source = incomingSource(id); return source ? [source] : []; });
  if (sources.length === 0) return null;
  return (<SourceFooter>
      Source:{" "}
      {sources.map((source, index) => (<span key={source.id}>{index ? "; " : ""}{source.url ? (<ExtLink className="xl" href={source.url} icon>{source.name}</ExtLink>) : ( source.name )}</span>))}
      .{sources.some((source) => source.id === "luke-sheet") ? " Members-elect stay unofficial until their state certifies. Seats not yet decided say “Result pending”." : ""}</SourceFooter>);
}

export function IncomingList({ delegation, stateName, headingId = "h-inc", now = new Date(), }: { delegation: IncomingDelegation; stateName: string; headingId?: string; now?: Date; }) {
  const phase = incomingPhase(now);
  if (phase.phase === "handed-over") return null;
  const seats = [...delegation.senators, ...delegation.representatives];
  const certified = seats.filter((seat) => seat.status === "certified");
  const unofficial = seats.filter((seat) => seat.status === "unofficial");
  const continuing = seats.filter((seat) => seat.status === "continuing");
  const pending = seats.filter((seat) => seat.status === "pending");
  const heading = phase.phase === "incoming" ? INCOMING_HEADING : "Incoming Congress (took office Jan 3, 2027)";
  const used = [...new Set(seats.map((seat) => seat.source))];
  return (<Section
      grouped id="incoming" headingId={headingId} title={heading} sub={<>{phase.phase === "incoming"
              ? `Who will hold ${stateName}’s ${delegation.senators.length} Senate and ${delegation.representatives.length} House seats in the ${INCOMING.congress}th Congress.`
              : `The ${INCOMING.congress}th Congress has convened. Our member list updates every Monday and will replace this section.`}</>}>
      <IncomingGroup id={`${headingId}-c`} title="Certified results" seats={certified} />
      <IncomingGroup id={`${headingId}-u`} title={MEMBERS_ELECT_HEADING} seats={unofficial} />
      <IncomingGroup id={`${headingId}-k`} title="Senators whose terms continue" seats={continuing} />
      <IncomingGroup id={`${headingId}-p`} title="Result pending" seats={pending} />
      <SourceList ids={used} /></Section>);
}

export function IncomingElsewhere({ now = new Date() }: { now?: Date }) {
  if (incomingPhase(now).phase === "handed-over") return null;
  const counts = incomingCounts();
  return (<Section
      grouped headingId="h-inc-all" title="Incoming Congress in every state" subId="incoming-summary" sub={<>{counts.total} seats in the 50 states: {counts.certified} certified, {counts.unofficial} members-elect (unofficial until certified), {counts.continuing} senators whose terms continue, {counts.pending} with the result pending.
            {INCOMING.delegatesLeftOut.length ? ` The ${INCOMING.delegatesLeftOut.length} delegates for D.C. and the territories are not covered.` : ""}</>}>
      <StatePick to="incoming" label="State" id="state-pick-incoming" /></Section>);
}

function rating(item: NewsSource): string { return item.ratings.map((row) => (row.rater ? `${row.label} · ${row.rater}` : row.label)).join("; "); }

function SourceCard({ item }: { item: NewsSource }) {
  return (<li className={`ns-c grid gap-[8px] [padding:18px_20px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [border-left:4px_solid_var(--border-strong)] ${item.side}`}>
      <h4 className="ns-n [font:700_18px/1.2_var(--serif)]">{item.site ? <ExtLink href={item.site} icon>{item.name}</ExtLink> : item.name}</h4>
      <p className={`lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold ${item.side}`}>{rating(item)}</p>
      <p className="text-[16px] text-(--text)">{item.beat}</p>
      <p className="text-[14px] text-(--text-muted)">
        <span className={`ns-st inline-flex items-center min-h-[22px] [padding:0_8px] mr-[8px] rounded-[4px] [font:700_14px/1_var(--sans)] tracking-normal text-(--text) [border:1px_solid_var(--border-strong)] ${item.feed ? "live" : ""}`}>{item.feed ? "Live headlines" : item.rights.kind === "commercial-prohibited" ? "Link only" : "Link out"}</span>
        {usageLine(item)}
      </p>
      <p className="ns-r [&_a]:[color:var(--link)] text-[14px] text-(--text-subtle)">Reuse terms: {item.rights.label}{item.termsUrl ? (<>{" · "}<ExtLink href={item.termsUrl}>Read the terms</ExtLink></>) : null}</p></li>);
}

export function NewsSources({ directory }: { directory: StateNewsDirectory }) {
  const liberal = directory.sources.filter((item) => item.side === "liberal");
  const conservative = directory.sources.filter((item) => item.side === "conservative");
  return (<section className="sec ns mt-[64px]" id="sources" aria-labelledby="h-ns">
      <div className="sec-head"><div><h2 id="h-ns" className="sec-t">{directory.name} news sources</h2><p className="sec-sub">{directory.mix.liberal} liberal and {directory.mix.conservative} conservative outlets, side by side. We show headlines and links, never their articles.</p></div></div>
      <div className="ns-bal [&_.conservative]:[background:var(--rep)] [&_.liberal]:[background:var(--dem)] [&_i]:block [&_i]:[border-radius:4px] flex gap-[4px] h-[8px] mb-[20px]" aria-hidden="true"><i className="liberal" style={{ flexGrow: directory.mix.liberal }} /><i className="conservative" style={{ flexGrow: directory.mix.conservative }} /></div>
      <div className="ns-g [@media(max-width:900px)]:grid-cols-1 [&_ul]:grid [&_ul]:gap-3 grid [grid-template-columns:1fr_1fr] gap-[20px]">
        <div><h3 className="ns-h flex items-center gap-[10px] mb-[12px] [font:600_16px/1.2_var(--sans)] text-(--text-muted)"><span className={leanClasses}>Liberal</span> {liberal.length} outlets</h3><ul role="list">{liberal.map((item) => (<SourceCard key={item.id} item={item} />))}</ul></div>
        <div>
          <h3 className="ns-h flex items-center gap-[10px] mb-[12px] [font:600_16px/1.2_var(--sans)] text-(--text-muted)">
            <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold conservative">Conservative</span> {conservative.length} outlets
          </h3>
          <ul role="list">{conservative.map((item) => (<SourceCard key={item.id} item={item} />))}</ul></div>
      </div>
      <SourceFooter open summary="Lean key" className="srcd max-w-[none] ns-key mt-[20px]">
        <dl>
          <div>
            <dt><span className={leanClasses}>Liberal</span> <span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold conservative">Conservative</span></dt>
            <dd>The outlet’s political lean. Blue and red always come with the word.</dd>
          </div>
          <div><dt>MBFC</dt><dd>Rated by Media Bias/Fact Check.</dd></div>
          <div><dt>AllSides</dt><dd>Rated by AllSides Media Bias Ratings.</dd></div>
          <div><dt>“Perspective”</dt><dd>Not rated by either. The label comes from the outlet’s own stated mission.</dd></div>
          <div>
            <dt><span className="lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold official">Official statement</span></dt>
            <dd>From a candidate’s or officeholder’s own office. No lean label.</dd></div></dl></SourceFooter></section>);
}

const leanClasses = "lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold liberal";

function NewsRow({ item, images = false }: { item: FeedItem; images?: boolean }) {
  return (<li className="nitem flex gap-[20px] [padding:20px_0] [border-bottom:1px_solid_var(--line)] items-start" data-cats={item.cats.join(" ")} data-races={item.races.map((race) => race.raceId).join(" ")} data-kind={item.kind}>
      <time className="nd" dateTime={item.date}>{dayLabel(item.date)}</time>
      <div className="nb min-w-0 flex-col items-start grid gap-4">
        <span className="nchips flex flex-wrap gap-3 items-center">
          <span className={`ntype inline-block text-[14px] font-bold rounded-ui [border-left:0] [padding:3px_12px] [background:rgb(var(--fg-rgb)_/_8%)] text-(--text) ${item.kind}`}>{item.kindLabel}</span>
          {item.races.length > 0 ? <span className="nrel-t [@media(max-width:760px)]:[font-size:16px] text-[14px] text-(--ink-2)">{item.races.map((race) => race.short).join(", ")}</span> : null}
        </span>
        <ExtLink className="nt [font:700_18px/1.2_var(--serif)] text-(--ink) no-underline [overflow-wrap:anywhere]" href={item.url} icon>{item.title}</ExtLink>
        <p className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2)"><span>{item.source}</span></p>
      </div>
      {images && item.image ? <NewsImg src={item.image.url} /> : null}</li>);
}

export function NewsList({ items, big, images }: { items: FeedItem[]; big?: boolean; images?: boolean }) { return (<ul className={big ? "news [border-top:1px_solid_var(--line)] big" : "news [border-top:1px_solid_var(--line)]"}>{items.map((item) => (<NewsRow key={item.url} item={item} images={images} />))}</ul>); }
