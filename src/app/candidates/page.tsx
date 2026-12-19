import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import { ExtLink } from "@/components/tv/ExtLink";
import { RaceSection } from "@/components/tv/RaceCard";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { stateConfig } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export const metadata = pageMeta({ title: "Candidates", path: "/candidates" });
export const revalidate = 3600;

export default function CandidatesPage() {
  const state = stateConfig();
  const races = allRaces(state);
  return (<PageShell nested crumbs={[{ href: "/", label: "Home" }, { label: "Candidates" }]} title="Candidates" >
      <p className="lede">Everyone on {state.name}’s {state.cycle} U.S. Senate and House ballots.</p>
      {races.map(race => <RaceSection key={race.raceId} race={race} />)}
      <SourceFooter>Source:{" "}{KY_BALLOT_SOURCES.slice(0, 2).map((source, index) => (<span key={source.url}>{index ? "; " : ""}<ExtLink className="xl" href={source.url} icon>{source.name}</ExtLink></span>))}</SourceFooter></PageShell>);
}
