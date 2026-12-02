import Link from "next/link";
import { initials } from "@/lib/tv/party";
import { racesToWatch, type HomePerson, type WatchCard } from "@/lib/tv/home";
import { eyebrow, section } from "@/lib/tv/nav";
import { SectionLead } from "./SectionLead";

function Side({ person }: { person: HomePerson }) {
  return (
    <span className={`vs-side ${person.party}`}>
      <span className={`vs-ph ${person.party}`}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={120} height={120} /> : <span className="ini">{initials(person.name)}</span>}</span>
    </span>
  );
}

function Name({ person }: { person: HomePerson }) {
  return (
    <span className={`vs-n pt ${person.party}`}>
      {person.name}
      <span className="vs-np"> ({person.partyTag})</span>
      {person.won ? <span className="won-h">Won</span> : null}
    </span>
  );
}

export function WatchCardView({ card }: { card: WatchCard }) {
  const [a, b] = card.pair;
  return (
    <li>
      <Link className="vs" href={`/races/${card.raceId}`}>
        <span className="vs-top">
          <span className="vs-tag">{card.tag}</span>
          <Side person={a} />
          <span className="vs-x" aria-hidden="true">
            VS
          </span>
          <Side person={b} />
        </span>
        <span className="vs-b">
          <span className="vs-t">{card.title}</span>
          <span className="vs-names">
            <Name person={a} /> <span className="vs-v">vs</span> <Name person={b} />
          </span>
          <span className="vs-why">
            <b>Why watch:</b> {card.reason}
          </span>
          {card.candidates > 2 ? <span className="vs-more">{card.candidates} candidates on the ballot</span> : null}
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
        <SectionLead id="h-races" eyebrow={eyebrow("races")} title="The races to watch." more={{ href: section("races").href, label: "All races" }}>
          Open seats first, then the races with the most money.
        </SectionLead>
        <ul className="vs-g" role="list">
          {cards.map((card) => (
            <WatchCardView key={card.raceId} card={card} />
          ))}
        </ul>
      </div>
    </section>
  );
}
