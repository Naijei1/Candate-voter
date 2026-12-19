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
    <li className={`crow2 ${person.party.key}${won ? " is-won" : ""}`}>
      <Link className="cr-a" href={`/candidates/${person.id}`}>
        <span className={`cr-ph relative w-[56px] h-[56px] rounded-[50%] overflow-hidden [background:var(--map-1)] grid [place-items:center] ${src ? "" : "noimg"}`}>
          {src ? <img src={src} alt="" loading="eager" width={56} height={56} /> : <span className="ini">{initials(person.name)}</span>}
        </span>
        <span className="cr-t max-w-[100%] flex flex-col items-start gap-[4px] min-w-0">
          <span className="cr-n max-w-[100%] flex flex-wrap items-baseline [gap:0_8px] max-w-[100%]">
            <span className="cname [overflow-wrap:anywhere] [font:700_22px/1.2_var(--serif)]">{person.name}</span>
            {won ? <span className="won-h text-(--text) inline-flex items-center ml-[8px] [padding:2px_8px] rounded-[6px] [font:700_14px/1.2_var(--sans)] tracking-[.04em] [vertical-align:1px] [background:transparent] [border:1px_solid_var(--text-muted)] [font:700_18px/1.2_var(--serif)] text-(--navy-800)">Won</span> : null}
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
    <ul className="crows [list-style:none] p-0 [margin:20px_0_0] grid gap-[8px] grid-cols-[minmax(0,_1fr)]" role="list" aria-label={`Candidates for ${race.title}`}>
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
    <Link className="rrow grid grid-cols-[48px_1fr_auto_auto_24px] gap-[16px] items-center [padding:14px_20px] no-underline text-(--ink) min-h-[72px]" href={`/races/${race.raceId}`}>
      <span className="num tabular-nums" aria-hidden="true">
        {race.office === "senate" ? "S" : race.district === "00" ? "AL" : Number(race.district)}
      </span>
      <span className="rt"><b>{race.title}</b><span>{count(race.people.length)}</span></span>
      <span className="faces inline-flex" aria-hidden="true">
        {race.people.map((person) => (
          <span className={`face${person.photo ? "" : "noimg"}`} key={person.id}>
            <span className="ini">{initials(person.name)}</span>
            {person.photo ? <img src={person.photo.small ?? person.photo.src} alt="" loading="lazy" width={48} height={48} /> : null}
          </span>
        ))}
      </span>
      {yours ? <span className="yours-tag text-[14px] font-bold text-(--on-navy) [background:var(--navy)] [padding:4px_10px] rounded-ui whitespace-nowrap">Your district</span> : <span className="rr-gap" />}
      <Icon name="right" size="sm" />
    </Link>
  );
}

export { count as candidateCount };
