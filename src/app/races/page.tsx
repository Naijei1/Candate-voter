import { Section, PageShell } from "@/components/layout"; import { pageMeta } from "@/lib/model"; import { WatchCardView } from "@/components/tv/home/HomeView";
import { StatePick } from "@/components/tv/StateExplorer"; import { ElectionNote } from "@/components/tv/RaceCard"; import { stateConfig } from "@/lib/model"; import { racesToWatch } from "@/lib/view";
export const metadata = pageMeta({ title: "Races to Watch", path: "/races" });
export default function RacesPage() { const state = stateConfig(); const cards = racesToWatch(state); return (<PageShell title="Races to Watch" lede={<>Every {state.name} U.S. Senate and House race with two or more candidates. Open seats first, then the races with the most money.</>} > <ElectionNote />
      <ul className="grid gap-5 md:grid-cols-3" role="list">{cards.map((card) => ( <WatchCardView key={card.raceId} card={card} /> ))}</ul>
      <Section grouped headingId="h-other" title={<>Federal races in every state</>} sub="FEC filings for each state’s U.S. Senate and House races, and who holds each seat now."> <StatePick to="races" label="State" /></Section></PageShell>); }
