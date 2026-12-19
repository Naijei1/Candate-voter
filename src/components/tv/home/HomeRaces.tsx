import Link from "next/link";
import { initials } from "@/lib/tv/party";
import { racesToWatch, type HomePerson, type WatchCard } from "@/lib/tv/home";
import { section } from "@/lib/tv/nav";
import { SectionLead } from "./SectionLead";

function Face({ person }: { person: HomePerson }) {
  return <span className="rw-ph flex-none w-[44px] h-[44px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] grid [place-items:center] [font:700_14px/1_var(--sans)] text-(--text-muted)">{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <span className="ini">{initials(person.name)}</span>}</span>;
}

function Name({ person }: { person: HomePerson }) {
  return (
    <span className="rw-n flex items-center gap-[12px] min-w-0">
      <Face person={person} />
      <span>
        <b>{person.name}</b>
        <span className="text-[14px] text-(--text-muted)">
          {person.partyTag}
          {person.won ? " · Won" : ""}
        </span>
      </span>
    </span>
  );
}

export function WatchCardView({ card }: { card: WatchCard }) {
  const [a, b] = card.pair;
  return (
    <li className="rw [border-bottom:1px_solid_var(--border)] max-w-[none]">
      <Link className="rw-a [margin-block:0] grid grid-cols-[minmax(0,_3fr)_minmax(0,_5fr)_minmax(0,_5fr)] [gap:16px_32px] items-center [padding:20px_0] text-(--text) no-underline" href={`/races/${card.raceId}`}>
        <span className="rw-t grid gap-[4px]">
          <b>{card.title}</b>
          <span className="text-[14px] text-(--text-muted)">{card.tag}</span>
        </span>
        <span className="rw-pair grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-[16px]">
          <Name person={a} />
          <Name person={b} />
        </span>
        <span className="text-(--text-muted) text-[16px]">
          {card.reason}
          {card.candidates > 2 ? <span className="rw-more"> {card.candidates} candidates on the ballot.</span> : null}
        </span>
      </Link>
    </li>
  );
}

export function HomeRaces() {
  const cards = racesToWatch().slice(0, 3);
  return (
    <section className="hs hs-races relative py-[96px]" id="races" aria-labelledby="h-races">
      <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
        <SectionLead id="h-races" title="Races to watch" more={{ href: section("races").href, label: "All races" }}>
          Open seats first, then the races with the most money.
        </SectionLead>
        <ul className="rws [border-top:1px_solid_var(--border)] mt-[8px]" role="list">
          {cards.map((card) => (
            <WatchCardView key={card.raceId} card={card} />
          ))}
        </ul>
      </div>
    </section>
  );
}
