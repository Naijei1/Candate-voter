import { Button, Icon, TextLink } from "@/components/ui";
import { pageMeta, section } from "@/lib/model";
import { PageShell, wrapperClasses } from "@/components/layout";
import { StatePick } from "@/components/tv/RaceCard";
import { SenateRaces } from "@/components/tv/NationalRaces";
import { kentuckyComparisons } from "@/lib/view";

export const metadata = pageMeta({ title: "Compare", path: "/compare" });
export default function ComparePage() {
  const comparisons = kentuckyComparisons();
  return (
    <div>
      <PageShell nested title="Compare" crumbs={[{ label: "Compare" }]} headerClassName="text-left" lede="Compare Kentucky candidates side by side. For other states, see who holds each seat and who filed.">
        <section className="mt-6" aria-labelledby="h-ky-compare">
          <h2 id="h-ky-compare" className="sec-t">Kentucky candidates, side by side</h2>
          <ul className="ruled-l" role="list">
            {comparisons.map((row) => (
              <li key={row.raceId}>
                <TextLink href={row.href}>{row.label}</TextLink>
              </li>
            ))}
          </ul>
        </section>
        <section className="mt-8" aria-labelledby="h-compare-states">
          <h2 id="h-compare-states" className="sec-t">Races in every state</h2>
          <StatePick to="races" label="State" id="state-pick-compare" submitLabel="See races" />
        </section>
        <section className="mt-8" aria-labelledby="h-compare-senate">
          <h2 id="h-compare-senate" className="sec-t">2026 U.S. Senate races</h2>
          <p className="sec-sub">Each link opens the race page.</p>
          <SenateRaces />
        </section>
      </PageShell>
      <div className={wrapperClasses}>
        <p className="flex flex-wrap gap-3 mt-10">
          <Button variant="ghost" size="sm" href={section("races").href}>Races to Watch<Icon name="arrow" size="sm" /></Button>
          <Button variant="ghost" size="sm" href={section("ask").href}>Ask the AI Tool how they differ<Icon name="arrow" size="sm" /></Button>
        </p>
      </div>
    </div>
  );
}
