import Link from "next/link";
import { PartyTag } from "@/components/ui/Guide";
import { Icon } from "@/components/ui/Icon";
import { initials } from "@/lib/tv/party";
import type { PersonView, RaceView } from "@/lib/tv/people";
import { isWinner } from "@/lib/tv/results-gate";

function winnerFirst(race: Pick<RaceView, "raceId" | "people">): PersonView[] {
  return [...race.people].sort((a, b) => Number(isWinner(race.raceId, b.name)) - Number(isWinner(race.raceId, a.name)));
}

export function RaceCard({ person, race }: { person: PersonView; race: Pick<RaceView, "raceId"> }) {
  const won = isWinner(race.raceId, person.name);
  const src = person.photo?.small ?? person.photo?.src ?? null;
  return (
    <li className={`crow2 [&_.cr-a]:grid [&_.cr-a]:grid-cols-[56px_minmax(0,_1fr)_18px] [&_.cr-a]:gap-[12px] [&_.cr-a]:items-center [&_.cr-a]:min-h-[72px] [&_.cr-a]:[padding:8px_12px_8px_8px] [&_.cr-a]:[background:var(--surface)] [&_.cr-a]:[border:1px_solid_var(--line)] [&_.cr-a]:rounded-[12px] [&_.cr-a]:text-(--ink) [&_.cr-a]:no-underline [&.is-won_.cr-a]:[box-shadow:inset_4px_0_0_#ABB4BE] [&.is-won_.cr-a:hover]:[box-shadow:inset_4px_0_0_#ABB4BE] [&_.cname]:[font:700_18px/1.2_var(--serif)] [&_.cname]:[display:-webkit-box] [&_.cname]:[-webkit-line-clamp:2] [&_.cname]:[-webkit-box-orient:vertical] [&_.cname]:overflow-hidden [@media(min-width:761px)]:[&_.cr-a]:grid-cols-[56px_minmax(0,_1fr)] [@media(min-width:761px)]:[&_.cr-a]:[padding:10px_12px_10px_10px] [@media(min-width:761px)]:[&_.cname]:text-[16px] [&_.cr-a:hover]:[border-color:var(--border)] [&_.cr-a]:[box-shadow:none] ${person.party.key}${won ? " is-won" : ""}`}>
      <Link className="cr-a [&_>_.ic]:text-(--ink-2) [@media(min-width:761px)]:[&_>_.ic]:hidden" href={`/candidates/${person.id}`}>
        <span className={`cr-ph [&_img]:absolute [&_img]:[inset:0] [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_img]:[object-position:50%_20%] [&_.ini]:[font:700_18px/1_var(--sans)] [&_.ini]:text-(--text) relative w-[56px] h-[56px] rounded-[50%] overflow-hidden [background:var(--map-1)] grid [place-items:center] ${src ? "" : "noimg"}`}>
          {src ? <img src={src} alt="" loading="eager" width={56} height={56} /> : <span className="ini">{initials(person.name)}</span>}
        </span>
        <span className="cr-t max-w-[100%] [&_:is(.ptag,_.pt)]:max-w-[100%] [&_:is(.ptag,_.pt)]:[white-space:normal] [&_:is(.ptag,_.pt)]:text-left flex flex-col items-start gap-[4px] min-w-0">
          <span className="cr-n max-w-[100%] flex flex-wrap items-baseline [gap:0_8px] max-w-[100%]">
            <span className="cname [overflow-wrap:anywhere] [@media(max-width:760px)]:text-[18px] [font:700_22px/1.2_var(--serif)]">{person.name}</span>
            {won ? <span className="won-h text-(--text) [@media(min-width:761px)]:text-[16px] inline-flex items-center ml-[8px] [padding:2px_8px] rounded-[6px] [font:700_14px/1.2_var(--sans)] tracking-[.04em] [vertical-align:1px] [background:transparent] [border:1px_solid_var(--text-muted)] [font:700_18px/1.2_var(--serif)] text-(--navy-800)">Won</span> : null}
          </span>
          <PartyTag party={person.party} size="sm" />
        </span>
        <Icon name="right" size="sm" />
      </Link>
    </li>
  );
}

export function RaceCards({ race }: { race: RaceView }) {
  return (
    <ul className="crows [&_li]:max-w-[none] [list-style:none] p-0 [margin:20px_0_0] grid gap-[8px] grid-cols-[minmax(0,_1fr)] [@media(min-width:761px)]:grid-cols-[repeat(auto-fill,_minmax(min(100%,_260px),_1fr))] [@media(min-width:761px)]:gap-[12px]" role="list" aria-label={`Candidates for ${race.title}`}>
      {winnerFirst(race).map((person) => (
        <RaceCard key={person.id} person={person} race={race} />
      ))}
    </ul>
  );
}

function count(n: number): string {
  return n === 1 ? "1 candidate" : `${n} candidates`;
}

export function RaceRow({ race, yours }: { race: RaceView; yours?: boolean }) {
  return (
    <Link className="rrow grid grid-cols-[48px_1fr_auto_auto_24px] gap-[16px] items-center [padding:14px_20px] no-underline text-(--ink) min-h-[72px] [&:hover]:[background:var(--band)] [&_.num]:w-[44px] [&_.num]:h-[44px] [&_.num]:rounded-[50%] [&_.num]:grid [&_.num]:[place-items:center] [&_.num]:[background:var(--surface-2)] [&_.num]:text-(--text) [&_.num]:[font:700_18px/1.15_var(--serif)] [&_.rt]:flex [&_.rt]:flex-col [&_.rt]:min-w-0 [&_.rt_b]:text-[18px] [&_.rt_span]:text-[16px] [&_.rt_span]:text-(--ink-2) [&_.end]:text-(--ink-2) [&_.rt_b]:[overflow-wrap:anywhere] [@media(max-width:760px)]:grid-cols-[44px_1fr_24px] [@media(max-width:760px)]:[padding:12px_16px] [@media(max-width:760px)]:[&_.faces]:hidden [@media(max-width:760px)]:[&_.yours-tag]:hidden [@media(max-width:760px)]:[&_.rr-gap]:hidden" href={`/races/${race.raceId}`}>
      <span className="num tabular-nums" aria-hidden="true">
        {race.office === "senate" ? "S" : race.district === "00" ? "AL" : Number(race.district)}
      </span>
      <span className="rt"><b>{race.title}</b><span>{count(race.people.length)}</span></span>
      <span className="faces inline-flex [&_.face]:w-[36px] [&_.face]:h-[36px] [&_.face_+_.face]:ml-[-10px]" aria-hidden="true">
        {race.people.map((person) => (
          <span className={`face${person.photo ? "" : "noimg"}`} key={person.id}>
            <span className="ini">{initials(person.name)}</span>
            {person.photo ? <img src={person.photo.small ?? person.photo.src} alt="" loading="lazy" width={48} height={48} /> : null}
          </span>
        ))}
      </span>
      {yours ? <span className="yours-tag text-[14px] font-bold text-(--on-navy) [background:var(--navy)] [padding:4px_10px] rounded-[999px] whitespace-nowrap">Your district</span> : <span className="rr-gap" />}
      <Icon name="right" size="sm" />
    </Link>
  );
}

export { count as candidateCount };
