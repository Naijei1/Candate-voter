import { PageShell, SourceFooter } from "@/components/layout";
import { pageMeta } from "@/lib/model";
import { StatePick } from "@/components/tv/RaceCard";
import { StateDirectory } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "Local races", path: "/local" });
export const revalidate = 3600;
export default function LocalPage() {
  return (
    <PageShell title="Local races" crumbs={[{ label: "Local races" }]} lede="Pick a state to see the local offices voters elect.">
      <StatePick to="local" label="Local offices in a state" />
      <StateDirectory to="local" />
      <SourceFooter>Office list: Elected Offices by State.</SourceFooter>
    </PageShell>
  );
}
