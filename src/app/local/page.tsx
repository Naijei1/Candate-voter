import { PageShell, SourceFooter } from "@/components/layout";
import { pageMeta } from "@/lib/model";
import { StateMap } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "Local races", path: "/local" });
export const revalidate = 3600;
export default function LocalPage() {
  return (
    <PageShell title="Local races" crumbs={[{ label: "Local races" }]} lede="Choose a state to see the local offices voters elect.">
      <StateMap id="state-pick-local" label="Local offices by state" to={["local"]} />
      <SourceFooter>Office list: Elected Offices by State.</SourceFooter>
    </PageShell>
  );
}
