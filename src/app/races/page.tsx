import type { Metadata } from "next";
import { WatchCardView } from "@/components/tv/home/HomeRaces";
import { StatePick } from "@/components/tv/StatePick";
import { ElectionNote } from "@/components/tv/Status";
import { stateConfig } from "@/lib/states";
import { racesToWatch } from "@/lib/tv/home";

export const metadata: Metadata = { alternates: { canonical: "/races" }, title: "Races to Watch" };

export default function RacesPage() {
  const state = stateConfig();
  const cards = racesToWatch(state);
  return (
    <div className="wrap page-root">
      <h1 className="t-h1 pt">Races to Watch</h1>
      <p className="lede">Every {state.name} U.S. Senate and House race with two or more candidates. Open seats first, then the races with the most money.</p>
      <ElectionNote />
      <ul className="vs-g all" role="list">
        {cards.map((card) => (
          <WatchCardView key={card.raceId} card={card} />
        ))}
      </ul>
      <section className="sec" aria-labelledby="h-other">
        <div className="sec-head">
          <div>
            <h2 id="h-other" className="sec-t">
              Federal races in every state
            </h2>
            <p className="sec-sub">FEC filings for each state’s U.S. Senate and House races, and who holds each seat now.</p>
          </div>
        </div>
        <StatePick to="races" label="State" />
      </section>
    </div>
  );
}
