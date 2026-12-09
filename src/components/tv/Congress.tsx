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

/** Official accounts from congress-legislators. Renders nothing when the dataset lists none. */
export function SocialLinks({ name, social }: { name: string; social: CongressMember["social"] | undefined }) {
  const links = socialLinks(social);
  if (links.length === 0) return null;
  return (
    <ul className="soc" role="list" aria-label={`Official social media accounts for ${name}`}>
      {links.map((link) => (
        <li key={link.platform}>
          <ExtLink className="soc-l" href={link.href} label={socialLabel(name, link)}>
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

/** Committee and subcommittee roles. Leadership roles show first; the full list opens on demand. */
export function CommitteeRoles({ bioguide, name }: { bioguide: string; name: string }) {
  const items = assignmentsFor(bioguide);
  if (items.length === 0) return null;
  const leads = items.filter((item) => item.role && item.role !== "Ex Officio");
  return (
    <div className="cm">
      {leads.length ? (
        <ul className="cm-lead" role="list" aria-label={`Leadership roles for ${name}`}>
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
              {item.role ? <span className="cm-r"> · {item.role}</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** One line under a list: where committee assignments come from and which Congress they belong to. */
export function CommitteeSourceLine() {
  return (
    <p className="src">
      Committees: {COMMITTEE_SOURCE.congress}th Congress assignments from{" "}
      <ExtLink className="xl" href={COMMITTEE_SOURCE.href} icon>
        {COMMITTEE_SOURCE.name}
      </ExtLink>{" "}
      (public domain), checked {dayLabel(COMMITTEE_SOURCE.retrievedAt.slice(0, 10))}. The {INCOMING.congress}th Congress sets its own assignments after it convenes.
    </p>
  );
}

export function SocialSourceLine() {
  return (
    <p className="src">
      Social media: official accounts listed in{" "}
      <ExtLink className="xl" href={CONGRESS_SOURCE.href} icon>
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
    <li className={`dg-m${partyClass(seat.party)}`}>
      <b>{pending ? incomingSeatLabel(seat) : seat.name}</b>
      {pending ? null : (
        <span>
          {incomingSeatLabel(seat)} · {seat.party ?? "Party not listed"}
        </span>
      )}
      <span className={`inc-s ${seat.status}`}>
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
    <div className="inc-g">
      <h3 id={id} className="inc-t">
        {title}
      </h3>
      {note ? <p className="sec-sub">{note}</p> : null}
      <ul className="dg-l" role="list" aria-labelledby={id}>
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
    <p className="src">
      Source:{" "}
      {sources.map((source, index) => (
        <span key={source.id}>
          {index ? "; " : ""}
          {source.url ? (
            <ExtLink className="xl" href={source.url} icon>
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

/**
 * The 120th Congress for one state: certified winners, unofficial members-elect, continuing senators and
 * pending seats, each with its source. Hides itself once the weekly sync has the new Congress.
 */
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
    <section className="sec" aria-labelledby={headingId} id="incoming">
      <div className="sec-head">
        <div>
          <h2 id={headingId} className="sec-t">
            {heading}
          </h2>
          <p className="sec-sub">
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

/** Nationwide roll-up and a state picker for the officeholders page. Counts of seats only: no votes, margins or projections. */
export function IncomingElsewhere({ now = new Date() }: { now?: Date }) {
  if (incomingPhase(now).phase === "handed-over") return null;
  const counts = incomingCounts();
  return (
    <section className="sec" aria-labelledby="h-inc-all">
      <div className="sec-head">
        <div>
          <h2 id="h-inc-all" className="sec-t">
            Incoming Congress in every state
          </h2>
          <p className="sec-sub" id="incoming-summary">
            {counts.total} seats in the 50 states: {counts.certified} certified, {counts.unofficial} members-elect (unofficial until certified), {counts.continuing} senators whose terms continue, {counts.pending} with the result pending.
            {INCOMING.delegatesLeftOut.length ? ` The ${INCOMING.delegatesLeftOut.length} delegates for D.C. and the territories are not covered.` : ""}
          </p>
        </div>
      </div>
      <StatePick to="incoming" label="State" id="state-pick-incoming" />
    </section>
  );
}
