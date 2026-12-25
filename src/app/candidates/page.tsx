import { PageShell, SourceFooter } from "@/components/layout";
import { pageMeta } from "@/lib/model";
import { SourceText } from "@/components/tv/SourceText";
import { StateMap } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "Candidates", path: "/candidates" });
export const revalidate = 3600;
export default function CandidatesPage() {
  return (
    <PageShell nested crumbs={[{ label: "Candidates" }]} title="Candidates">
      <p className="lede">Choose a state to see who filed with the FEC.</p>
      <StateMap id="state-pick-candidates" label="Candidates by state" to={["races"]} />
      <SourceFooter source><SourceText href="https://www.fec.gov/data/candidates/">Federal Election Commission (FEC)</SourceText></SourceFooter>
    </PageShell>
  );
}
