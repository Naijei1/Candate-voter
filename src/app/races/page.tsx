import { PageShell } from "@/components/layout";
import { pageMeta } from "@/lib/model";
import { StateMap } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "Races to Watch", path: "/races" });
export default function RacesPage() {
  return (
    <PageShell title="Races to Watch" crumbs={[{ label: "Races to Watch" }]} lede={<>Choose a state to see its U.S. House and Senate races and who filed with the FEC. Every U.S. Senate seat on the 2026 ballot.</>}>
      <StateMap id="state-pick-races" label="Races by state" to={["races", "senate"]} />
    </PageShell>
  );
}
