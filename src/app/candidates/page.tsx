import { PageShell, SourceFooter } from "@/components/layout";
import { pageMeta } from "@/lib/model";
import { SourceText } from "@/components/tv/SourceText";
import { StatePick } from "@/components/tv/RaceCard";
import { StateDirectory } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "Candidates", path: "/candidates" });
export const revalidate = 3600;
export default function CandidatesPage() {
  return (
    <PageShell nested crumbs={[{ label: "Candidates" }]} title="Candidates">
      <StatePick to="races" label="State" id="state-pick-candidates" />
      <p className="lede">Pick a state to see who filed with the FEC.</p>
      <StateDirectory to="races" />
      <SourceFooter source><SourceText href="https://www.fec.gov/data/candidates/">Federal Election Commission (FEC)</SourceText></SourceFooter>
    </PageShell>
  );
}
