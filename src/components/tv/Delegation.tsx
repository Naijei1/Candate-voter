import { Disclosure } from "@/components/blocks";
import { PartyTag, Portrait, TextLink } from "@/components/ui";
import { DelegationFilter, type SeatItem } from "@/components/tv/client/DelegationFilter";
import { CommitteeItems, CommitteeSourceLine, SocialLinks, SocialSourceLine, counted, leadershipRoles, roleText } from "@/components/tv/Congress";
import { ExtLink } from "@/components/tv/ExtLink";
import { Section, SourceFooter } from "@/components/layout";
import { dayLabel, initials, partyInfo } from "@/lib/model";
import { CONGRESS_SOURCE, assignmentsFor, type CongressMember, type Delegation } from "@/lib/officials";

const FILTER_MIN = 10;
const linkClass = "frame-btn dm-link no-underline";

export type MemberDecor = {
  photo?: string | null;
  race?: { href: string; title: string } | null;
  term?: string;
};

function seatName(district: number | null): string {
  return district ? `District ${district}` : "At-large seat";
}

function MemberLinks({ member }: { member: CongressMember }) {
  if (!member.url) return null;
  return (
    <ul className="dm-links" role="list" aria-label={`Official website for ${member.name}`}>
      <li><ExtLink className={linkClass} href={member.url} label={member.name} icon>Official website</ExtLink></li>
    </ul>
  );
}

function MemberCard({ member, decor }: { member: CongressMember; decor?: MemberDecor }) {
  const items = assignmentsFor(member.bioguide);
  const leads = leadershipRoles(items);
  const photo = decor?.photo ?? null;
  return (
    <div className="frame dm">
      <div className="frame-b dm-body">
        <div className="dm-head">
          {photo ? <span className="oph w-16 h-20 rounded-card overflow-hidden flex-none grid place-items-center"><Portrait src={photo} alt="" width={64} height={80} /></span> : member.office === "house" && decor ? <span className="oph noimg w-16 h-20 rounded-card overflow-hidden flex-none grid place-items-center"><span className="ini">{initials(member.name)}</span></span> : null}
          <h4 className="dm-name">{member.name}</h4>
          <PartyTag party={partyInfo(member.party)} size="sm" />
        </div>
        <p className="dm-meta">
          <b>{member.office === "senate" ? "U.S. Senator" : seatName(member.district)}</b>
          {" · "}{decor?.term ?? `Term ends ${dayLabel(member.termEnd)}`}
        </p>
        {decor?.race ? <p><span className="muted">2026 race: </span><TextLink href={decor.race.href}>{decor.race.title}</TextLink></p> : null}
        <MemberLinks member={member} />
        <SocialLinks name={member.name} social={member.social} />
      </div>
      {leads.length ? (
        <ul className="dm-roles" role="list" aria-label={`Leadership roles for ${member.name}`}>
          {leads.map((item) => (
            <li key={item.id}><span className="ui-badge">{item.role}</span><span>{roleText(item)}</span></li>
          ))}
        </ul>
      ) : null}
      {items.length ? (
        <Disclosure className="dm-more" label={<>Committees and subcommittees ({items.length})<span className="sr"> for {member.name}</span></>}>
          <CommitteeItems items={items} />
        </Disclosure>
      ) : null}
    </div>
  );
}

function VacantCard({ district }: { district: number }) {
  return (
    <div className="frame dm">
      <div className="frame-b dm-body">
        <h4 className="dm-name">{seatName(district)}</h4>
        <p className="dm-meta">No current member in our records.</p>
      </div>
    </div>
  );
}

function houseSeats(delegation: Delegation, decorate?: (member: CongressMember) => MemberDecor): SeatItem[] {
  const filled = delegation.representatives.map((member) => ({
    key: member.bioguide,
    label: `${member.name} ${seatName(member.district)}`,
    district: member.district ?? 0,
    card: <MemberCard member={member} decor={decorate?.(member)} />,
  }));
  const vacant = delegation.vacantDistricts.map((code) => ({
    key: `vacant-${code}`,
    label: seatName(Number(code)),
    district: Number(code),
    card: <VacantCard district={Number(code)} />,
  }));
  return [...filled, ...vacant].sort((a, b) => a.district - b.district);
}

export function DelegationList({ delegation, stateName, headingId = "h-dg", decorate }: { delegation: Delegation; stateName: string; headingId?: string; decorate?: (member: CongressMember) => MemberDecor }) {
  const seats = houseSeats(delegation, decorate);
  return (<Section grouped id="delegation" headingId={headingId} title={<>{stateName} in Congress now</>} sub={<>{delegation.senators.length} {counted(delegation.senators.length, "U.S. Senator", "U.S. Senators")} and {delegation.representatives.length} {counted(delegation.representatives.length, "U.S. Representative", "U.S. Representatives")} serving today.</>} >
      {delegation.senators.length ? (
        <div className="dm-group">
          <h3 id={`${headingId}-s`}>{counted(delegation.senators.length, "U.S. Senator", "U.S. Senators")}</h3>
          <ul className="dm-grid" role="list" aria-labelledby={`${headingId}-s`}>
            {delegation.senators.map((member) => <li key={member.bioguide}><MemberCard member={member} decor={decorate?.(member)} /></li>)}
          </ul>
        </div>
      ) : null}
      <div className="dm-group">
        <h3 id={`${headingId}-r`}>{counted(seats.length, "U.S. Representative", "U.S. Representatives")}</h3>
        {seats.length >= FILTER_MIN ? (
          <DelegationFilter labelledBy={`${headingId}-r`} seats={seats} />
        ) : (
          <ul className="dm-grid" role="list" aria-labelledby={`${headingId}-r`}>
            {seats.map((seat) => <li key={seat.key}>{seat.card}</li>)}
          </ul>
        )}
      </div>
      <div className="frame dm-src">
        <SourceFooter source><ExtLink href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>{" "}(public domain), checked {dayLabel(CONGRESS_SOURCE.retrievedAt.slice(0, 10))}.</SourceFooter>
        <SocialSourceLine />
        <CommitteeSourceLine />
      </div>
    </Section>);
}
