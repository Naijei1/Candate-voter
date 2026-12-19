import { ExtLink } from "@/components/tv/ExtLink";
import { assignmentsFor, COMMITTEE_SOURCE, type MemberAssignment } from "@/lib/congress/committees";
import {
  INCOMING,
  INCOMING_HEADING,
  MEMBERS_ELECT_HEADING,
  incomingCounts,
  incomingPhase,
  incomingSeatLabel,
  incomingSource,
  incomingStatusLabel,
  type IncomingDelegation,
  type IncomingSeat,
} from "@/lib/congress/incoming";
import type { CongressMember } from "@/lib/congress/legislators";
import { socialLabel, socialLinks } from "@/lib/congress/social";
import { CONGRESS_SOURCE } from "@/lib/congress/officeholders";
import { StatePick } from "@/components/tv/StatePick";
import { dayLabel } from "@/lib/format";

function partyClass(party: string | null): string {
  if (party && /^democrat/i.test(party)) return " dem";
  if (party && /^republican/i.test(party)) return " rep";
  return "";
}

export function SocialLinks({ name, social }: { name: string; social: CongressMember["social"] | undefined }) {
  const links = socialLinks(social);
  if (links.length === 0) return null;
  return (
    <ul className="soc flex flex-wrap mt-[8px] [gap:0_16px]" role="list" aria-label={`Official social media accounts for ${name}`}>
      {links.map((link) => (
        <li key={link.platform}>
          <ExtLink className="soc-l inline-flex items-center justify-center min-w-0 min-h-[44px] p-0 [border:0] rounded-none text-(--link) text-[16px] font-normal underline [&:hover]:[border-color:var(--text)] [&:hover]:underline [background:none] [text-underline-offset:3px] [a&]:min-w-[44px] [a&]:p-0 [a&]:[border:0] [a&]:rounded-none [a&]:[background:none] [a&]:font-normal [a&]:text-(--link) [a&]:underline [a&]:[text-underline-offset:3px] [&:hover]:text-(--text) [&_a]:min-w-[44px] [&_a]:justify-start [a&]:justify-start [a&]:inline-flex [a&]:items-center [a&]:min-h-[44px]" href={link.href} label={socialLabel(name, link)}>
            {link.network}
          </ExtLink>
        </li>
      ))}
    </ul>
  );
}

function roleText(item: MemberAssignment): string {
  return item.subcommittee ? `${item.committee}: ${item.subcommittee} Subcommittee` : item.committee;
}

export function CommitteeRoles({ bioguide, name }: { bioguide: string; name: string }) {
  const items = assignmentsFor(bioguide);
  if (items.length === 0) return null;
  const leads = items.filter((item) => item.role && item.role !== "Ex Officio");
  return (
    <div className="cm mt-[8px] text-[16px] text-(--text-muted) [&_summary]:flex [&_summary]:items-center [&_summary]:min-h-[44px] [&_summary]:cursor-pointer [&_summary]:text-(--text) [&_summary]:font-semibold [&_details_ul]:flex [&_details_ul]:flex-col [&_details_ul]:gap-[8px] [&_details_ul]:[padding:4px_0_8px] [&_details_ul]:[overflow-wrap:anywhere]">
      {leads.length ? (
        <ul className="cm-lead [&_b]:text-(--text) flex flex-col gap-[4px] mb-[4px] wrap-anywhere" role="list" aria-label={`Leadership roles for ${name}`}>
          {leads.map((item) => (
            <li key={item.id}>
              <b>{item.role}</b> {roleText(item)}
            </li>
          ))}
        </ul>
      ) : null}
      <details>
        <summary>
          Committees and subcommittees ({items.length})<span className="sr"> for {name}</span>
        </summary>
        <ul role="list">
          {items.map((item) => (
            <li key={item.id}>
              {roleText(item)}
              {item.role ? <span className="cm-r text-(--text) font-semibold"> · {item.role}</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function CommitteeSourceLine() {
  return (
    <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
      Committees: {COMMITTEE_SOURCE.congress}th Congress assignments from{" "}
      <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={COMMITTEE_SOURCE.href} icon>
        {COMMITTEE_SOURCE.name}
      </ExtLink>{" "}
      (public domain), checked {dayLabel(COMMITTEE_SOURCE.retrievedAt.slice(0, 10))}. The {INCOMING.congress}th Congress sets its own assignments after it convenes.
    </p>
  );
}

export function SocialSourceLine() {
  return (
    <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
      Social media: official accounts listed in{" "}
      <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={CONGRESS_SOURCE.href} icon>
        {CONGRESS_SOURCE.name}
      </ExtLink>
      , checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}. Only accounts that dataset lists are linked.
    </p>
  );
}

function IncomingCard({ seat }: { seat: IncomingSeat }) {
  const pending = seat.status === "pending";
  const kind = seat.kind === "new" ? "New member" : seat.kind === "reelected" ? "Re-elected" : seat.kind === "continuing" ? "Term not up in 2026" : null;
  return (
    <li className={`dg-m grid flex-col gap-[4px] [padding:16px_0] [border:0] [border-left:4px_solid_var(--line-2)] rounded-none [background:none] [&.dem]:[border-left:6px_solid_var(--party-d)] [&.rep]:[border-left:6px_solid_var(--party-r)] [&_span]:text-(--text-muted) [&_span]:text-[16px] [&_.sm]:text-[14px] [&_.sm]:text-(--text-subtle) [&_.xl]:mt-[4px] [&_.xl]:min-h-[44px] [&_.xl]:inline-flex [&_.xl]:items-center [&_b]:[overflow-wrap:anywhere] [&_.cm-r]:text-(--text) [&_.cm-lead_b]:text-(--text) grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [column-gap:32px] [row-gap:2px] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none] [&.dem]:grid [&.dem]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [&.dem]:[column-gap:32px] [&.dem]:[row-gap:2px] [&.dem]:[padding:16px_0] [&.dem]:[border:0] [&.dem]:[border-bottom:1px_solid_var(--border)] [&.dem]:rounded-none [&.dem]:[background:none] [&.dem]:[box-shadow:none] [&.dem]:max-w-[none] [&.rep]:grid [&.rep]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_5fr)] [&.rep]:[column-gap:32px] [&.rep]:[row-gap:2px] [&.rep]:[padding:16px_0] [&.rep]:[border:0] [&.rep]:[border-bottom:1px_solid_var(--border)] [&.rep]:rounded-none [&.rep]:[background:none] [&.rep]:[box-shadow:none] [&.rep]:max-w-[none] [&_>_b]:[grid-column:1] [&_>_b]:text-[18px] [&_>_span:first-of-type]:[grid-column:1] [&_>_.inc-s]:[grid-column:2] [&_>_.sm]:[grid-column:2] [&_>_.xl]:[grid-column:3] [&_>_.xl]:[grid-row:1] [&_>_.xl]:mt-0 [&_>_.soc]:[grid-column:3] [&_>_.soc]:[grid-row:2_/_span_2] [&_>_.soc]:mt-0 [&_>_.cm]:[grid-column:1_/_-1] [@media(max-width:760px)]:grid-cols-[1fr] [@media(max-width:760px)]:[&.dem]:grid-cols-[1fr] [@media(max-width:760px)]:[&.rep]:grid-cols-[1fr] [@media(max-width:760px)]:[&_>_*]:[grid-column:1]! [@media(max-width:760px)]:[&_>_*]:[grid-row:auto]!${partyClass(seat.party)}`}>
      <b>{pending ? incomingSeatLabel(seat) : seat.name}</b>
      {pending ? null : (
        <span>
          {incomingSeatLabel(seat)} · {seat.party ?? "Party not listed"}
        </span>
      )}
      <span className={`inc-s [&.certified]:text-(--text) [&.pending]:text-(--accent-t) font-semibold ${seat.status}`}>
        {incomingStatusLabel(seat)}
        {kind && !pending ? ` · ${kind}` : ""}
        {seat.status === "certified" && seat.certifiedOn ? ` · ${dayLabel(seat.certifiedOn)}` : ""}
      </span>
      {seat.note ? <span className="sm">{seat.note}</span> : null}
    </li>
  );
}

function IncomingGroup({ id, title, seats, note }: { id: string; title: string; seats: IncomingSeat[]; note?: string }) {
  if (seats.length === 0) return null;
  return (
    <div className="mt-[24px]">
      <h3 id={id} className="[font:700_18px/1.3_var(--serif)] mb-[8px]">
        {title}
      </h3>
      {note ? <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">{note}</p> : null}
      <ul className="grid-cols-[repeat(auto-fill,_minmax(min(100%,_260px),_1fr))] gap-[12px] block [border-top:1px_solid_var(--border)]" role="list" aria-labelledby={id}>
        {seats.map((seat) => (
          <IncomingCard key={`${seat.office}-${seat.senateClass ?? ""}-${seat.district ?? ""}-${seat.state}`} seat={seat} />
        ))}
      </ul>
    </div>
  );
}

function SourceList({ ids }: { ids: string[] }) {
  const sources = ids.flatMap((id) => {
    const source = incomingSource(id);
    return source ? [source] : [];
  });
  if (sources.length === 0) return null;
  return (
    <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
      Source:{" "}
      {sources.map((source, index) => (
        <span key={source.id}>
          {index ? "; " : ""}
          {source.url ? (
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={source.url} icon>
              {source.name}
            </ExtLink>
          ) : (
            source.name
          )}
        </span>
      ))}
      .{sources.some((source) => source.id === "luke-sheet") ? " Members-elect stay unofficial until their state certifies. Seats not yet decided say “Result pending”." : ""}
    </p>
  );
}

export function IncomingList({
  delegation,
  stateName,
  headingId = "h-inc",
  now = new Date(),
}: {
  delegation: IncomingDelegation;
  stateName: string;
  headingId?: string;
  now?: Date;
}) {
  const phase = incomingPhase(now);
  if (phase.phase === "handed-over") return null;
  const seats = [...delegation.senators, ...delegation.representatives];
  const certified = seats.filter((seat) => seat.status === "certified");
  const unofficial = seats.filter((seat) => seat.status === "unofficial");
  const continuing = seats.filter((seat) => seat.status === "continuing");
  const pending = seats.filter((seat) => seat.status === "pending");
  const heading = phase.phase === "incoming" ? INCOMING_HEADING : "Incoming Congress (took office Jan 3, 2027)";
  const used = [...new Set(seats.map((seat) => seat.source))];
  return (
    <section className={sectionClasses} aria-labelledby={headingId} id="incoming">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id={headingId} className={sectionTitleClasses}>
            {heading}
          </h2>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">
            {phase.phase === "incoming"
              ? `Who will hold ${stateName}’s ${delegation.senators.length} Senate and ${delegation.representatives.length} House seats in the ${INCOMING.congress}th Congress.`
              : `The ${INCOMING.congress}th Congress has convened. Our member list updates every Monday and will replace this section.`}
          </p>
        </div>
      </div>
      <IncomingGroup id={`${headingId}-c`} title="Certified results" seats={certified} />
      <IncomingGroup id={`${headingId}-u`} title={MEMBERS_ELECT_HEADING} seats={unofficial} />
      <IncomingGroup id={`${headingId}-k`} title="Senators whose terms continue" seats={continuing} />
      <IncomingGroup id={`${headingId}-p`} title="Result pending" seats={pending} />
      <SourceList ids={used} />
    </section>
  );
}

export function IncomingElsewhere({ now = new Date() }: { now?: Date }) {
  if (incomingPhase(now).phase === "handed-over") return null;
  const counts = incomingCounts();
  return (
    <section className={sectionClasses} aria-labelledby="h-inc-all">
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id="h-inc-all" className={sectionTitleClasses}>
            Incoming Congress in every state
          </h2>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]" id="incoming-summary">
            {counts.total} seats in the 50 states: {counts.certified} certified, {counts.unofficial} members-elect (unofficial until certified), {counts.continuing} senators whose terms continue, {counts.pending} with the result pending.
            {INCOMING.delegatesLeftOut.length ? ` The ${INCOMING.delegatesLeftOut.length} delegates for D.C. and the territories are not covered.` : ""}
          </p>
        </div>
      </div>
      <StatePick to="incoming" label="State" id="state-pick-incoming" />
    </section>
  );
}

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");
