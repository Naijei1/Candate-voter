import Link from "next/link";
import { initials } from "@/lib/tv/party";
import { racesToWatch, type HomePerson, type WatchCard } from "@/lib/tv/home";
import { section } from "@/lib/tv/nav";
import { SectionLead } from "./SectionLead";

function Face({ person }: { person: HomePerson }) {
  return <span className="rw-ph [&_img]:w-full [&_img]:h-full [&_img]:object-cover flex-none w-[44px] h-[44px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] grid [place-items:center] [font:700_14px/1_var(--sans)] text-(--text-muted)">{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <span className="ini">{initials(person.name)}</span>}</span>;
}

function Name({ person }: { person: HomePerson }) {
  return (
    <span className="rw-n [&_>_span:last-child]:grid [&_>_span:last-child]:min-w-0 [&_b]:font-semibold [&_b]:[overflow-wrap:anywhere] flex items-center gap-[12px] min-w-0">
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
      <Link className="rw-a [&:hover_.rw-t_b]:underline [@media(max-width:900px)]:grid-cols-[1fr] [@media(max-width:900px)]:gap-[12px] [margin-block:0] grid grid-cols-[minmax(0,_3fr)_minmax(0,_5fr)_minmax(0,_5fr)] [gap:16px_32px] items-center [padding:20px_0] text-(--text) no-underline" href={`/races/${card.raceId}`}>
        <span className="rw-t [&_b]:[font:700_20px/1.25_var(--serif)] [&_b]:text-(--cream) grid gap-[4px]">
          <b>{card.title}</b>
          <span className="text-[14px] text-(--text-muted)">{card.tag}</span>
        </span>
        <span className="rw-pair [@media(max-width:420px)]:grid-cols-[1fr] [@media(max-width:420px)]:gap-[10px] grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-[16px]">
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
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-races relative py-[96px]" id="races" aria-labelledby="h-races">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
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
