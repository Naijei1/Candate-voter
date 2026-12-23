import { PageShell, SourceFooter } from "@/components/layout"; import { pageMeta, stateConfig } from "@/lib/model"; import { ExtLink } from "@/components/tv/ExtLink";
import { RaceSection, StatePick } from "@/components/tv/RaceCard"; import { KY_BALLOT_SOURCES, allRaces } from "@/lib/view";
export const metadata = pageMeta({ title: "Candidates", path: "/candidates" });
export const revalidate = 3600;
export default function CandidatesPage() { const state = stateConfig(); const races = allRaces(state); return (<PageShell nested crumbs={[{ label: "Candidates" }]} title="Candidates" >
      <StatePick to="races" label="State" id="state-pick-candidates" />
      <p className="lede">Pick a state to see who filed with the FEC. Kentucky’s ballot candidates are listed below.</p> {races.map(race => <RaceSection key={race.raceId} race={race} />)}
      <SourceFooter source>{KY_BALLOT_SOURCES.slice(0, 2).map((source, index) => (<span key={source.url}>{index ? "; " : ""}<ExtLink href={source.url} icon>{source.name}</ExtLink></span>))}</SourceFooter></PageShell>); }
