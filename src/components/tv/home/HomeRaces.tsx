import Link from "next/link";
import { initials } from "@/lib/tv/party";
import { racesToWatch, type HomePerson, type WatchCard } from "@/lib/tv/home";
import { section } from "@/lib/tv/nav";
import { SectionLead } from "./SectionLead";

function Face({ person }: { person: HomePerson }) {
  return <span className="rw-ph">{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <span className="ini">{initials(person.name)}</span>}</span>;
}

function Name({ person }: { person: HomePerson }) {
  return (
    <span className="rw-n">
      <Face person={person} />
      <span>
        <b>{person.name}</b>
        <span className="rw-p">
          {person.partyTag}
          {person.won ? " · Won" : ""}
        </span>
      </span>
    </span>
  );
}

/** One race as a ruled row: the race and its status, the two leading candidates, and the reason it is worth watching. */
export function WatchCardView({ card }: { card: WatchCard }) {
  const [a, b] = card.pair;
  return (
    <li className="rw">
      <Link className="rw-a" href={`/races/${card.raceId}`}>
        <span className="rw-t">
          <b>{card.title}</b>
          <span className="rw-tag">{card.tag}</span>
        </span>
        <span className="rw-pair">
          <Name person={a} />
          <Name person={b} />
        </span>
        <span className="rw-why">
          {card.reason}
          {card.candidates > 2 ? <span className="rw-more"> {card.candidates} candidates on the ballot.</span> : null}
        </span>
      </Link>
    </li>
  );
}

/** Section 6: the biggest Kentucky races, face to face. Reasons are facts from filings and FEC reports, never ratings. */
export function HomeRaces() {
  const cards = racesToWatch().slice(0, 3);
  return (
    <section className="hs hs-races" id="races" aria-labelledby="h-races">
      <div className="wrap">
        <SectionLead id="h-races" title="Races to watch" more={{ href: section("races").href, label: "All races" }}>
          Open seats first, then the races with the most money.
        </SectionLead>
        <ul className="rws" role="list">
          {cards.map((card) => (
            <WatchCardView key={card.raceId} card={card} />
          ))}
        </ul>
      </div>
    </section>
  );
}
