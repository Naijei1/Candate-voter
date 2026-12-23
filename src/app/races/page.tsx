import { Section, PageShell } from "@/components/layout"; import { pageMeta, stateConfig } from "@/lib/model"; import { WatchCardView } from "@/components/tv/home/HomeView";
import { StatePick } from "@/components/tv/RaceCard";   import { racesToWatch } from "@/lib/view";
export const metadata = pageMeta({ title: "Races to Watch", path: "/races" });
export default function RacesPage() { const state = stateConfig(); const cards = racesToWatch(state); return (<PageShell title="Races to Watch" crumbs={[{ label: "Races to Watch" }]} lede={<>Pick a state to see its U.S. House and Senate races and who filed with the FEC.</>} >
      <StatePick to="races" label="State" id="state-pick-races" />
      <Section grouped headingId="h-ky" title="Races to watch in Kentucky" sub="Open seats first, then the races with the most money.">
        <ul className="grid gap-5 md:grid-cols-3" role="list">{cards.map((card) => ( <WatchCardView key={card.raceId} card={card} /> ))}</ul>
      </Section></PageShell>); }
