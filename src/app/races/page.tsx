import { Section, PageShell } from "@/components/layout";
import { pageMeta } from "@/lib/model";
import { StatePick } from "@/components/tv/RaceCard";
import { SenateRaces, StateDirectory } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "Races to Watch", path: "/races" });
export default function RacesPage() {
  return (
    <PageShell title="Races to Watch" crumbs={[{ label: "Races to Watch" }]} lede={<>Pick a state to see its U.S. House and Senate races and who filed with the FEC.</>}>
      <StatePick to="races" label="State" id="state-pick-races" />
      <Section grouped headingId="h-sen" title="U.S. Senate races" sub="Every U.S. Senate seat on the 2026 ballot. Pick a state for its House races.">
        <SenateRaces />
      </Section>
      <Section grouped headingId="h-st" title="House races by state">
        <StateDirectory to="races" />
      </Section>
    </PageShell>
  );
}
