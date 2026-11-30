import Link from "next/link";
import { PartyTag } from "./bits";
import { Icon } from "./Icon";
import { initials } from "@/lib/tv/party";
import type { PersonView, RaceView } from "@/lib/tv/people";
import { isWinner } from "@/lib/tv/results-gate";

/** Candidates with the winner first, then the ballot order. */
export function winnerFirst(race: Pick<RaceView, "raceId" | "people">): PersonView[] {
  return [...race.people].sort((a, b) => Number(isWinner(race.raceId, b.name)) - Number(isWinner(race.raceId, a.name)));
}

/** One candidate as a compact row: photo, name, party and "Won". The whole row opens the profile. */
export function RaceCard({ person, race }: { person: PersonView; race: Pick<RaceView, "raceId"> }) {
  const won = isWinner(race.raceId, person.name);
  const src = person.photo?.small ?? person.photo?.src ?? null;
  return (
    <li className={`crow2 ${person.party.key}${won ? " is-won" : ""}`}>
      <Link className="cr-a" href={`/candidates/${person.id}`}>
        <span className={`cr-ph${src ? "" : " noimg"}`}>
          {src ? <img src={src} alt="" loading="eager" width={56} height={56} /> : <span className="ini">{initials(person.name)}</span>}
        </span>
        <span className="cr-t">
          <span className="cr-n">
            <span className="cname">{person.name}</span>
            {won ? <span className="won-h">Won</span> : null}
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
    <ul className="crows" role="list" aria-label={`Candidates for ${race.title}`}>
      {winnerFirst(race).map((person) => (
        <RaceCard key={person.id} person={person} race={race} />
      ))}
    </ul>
  );
}

function count(n: number): string {
  return n === 1 ? "1 candidate" : `${n} candidates`;
}

/** One race as a list row: number, title, candidate count and faces. */
export function RaceRow({ race, yours }: { race: RaceView; yours?: boolean }) {
  return (
    <Link className="rrow" href={`/races/${race.raceId}`}>
      <span className="num" aria-hidden="true">
        {race.office === "senate" ? "S" : race.district === "00" ? "AL" : Number(race.district)}
      </span>
      <span className="rt">
        <b>{race.title}</b>
        <span>{count(race.people.length)}</span>
      </span>
      <span className="faces" aria-hidden="true">
        {race.people.map((person) => (
          <span className={`face${person.photo ? "" : " noimg"}`} key={person.id}>
            <span className="ini">{initials(person.name)}</span>
            {person.photo ? <img src={person.photo.small ?? person.photo.src} alt="" loading="lazy" width={48} height={48} /> : null}
          </span>
        ))}
      </span>
      {yours ? <span className="yours-tag">Your district</span> : <span className="rr-gap" />}
      <Icon name="right" size="sm" />
    </Link>
  );
}

export { count as candidateCount };
