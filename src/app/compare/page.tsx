import { Icon, NavigationLink as Link } from "@/components/ui";
import { ActionLink } from "@/components/tv/ActionLink";
import { pageMeta, section } from "@/lib/model";
import { PageShell, wrapperClasses } from "@/components/layout";
import { StatePick } from "@/components/tv/RaceCard";
import { SenateRaces } from "@/components/tv/NationalRaces";
import { kentuckyComparisons } from "@/lib/view";

export const metadata = pageMeta({ title: "Compare", path: "/compare" });

function Matchup({ href, label }: { href: string; label: string }) {
  const [office, ...rest] = label.split(" · ");
  const names = rest.join(" · ");
  return (
    <Link data-block className="match" href={href}>
      {names ? <span className="match-o">{office}</span> : null}{" "}
      <b className="match-n">{names || office}</b>{" "}
      <span className="match-go">Compare<Icon name="right" size="xs" /></span>
    </Link>
  );
}

export default function ComparePage() {
  const comparisons = kentuckyComparisons();
  return (
    <div>
      <PageShell nested title="Compare" crumbs={[{ label: "Compare" }]} headerClassName="text-left" lede="Compare Kentucky candidates side by side. For other states, see who holds each seat and who filed.">
        <section className="mt-6" aria-labelledby="h-ky-compare">
          <h2 id="h-ky-compare" className="sec-t">Kentucky candidates, side by side</h2>
          <ul className="matches" role="list">
            {comparisons.map((row) => (
              <li key={row.raceId}>
                <Matchup href={row.href} label={row.label} />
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
        <nav className="next-acts" aria-label="More ways to compare">
          <ActionLink icon="flag" href={section("races").href}>Races to Watch</ActionLink>
          <ActionLink icon="ask" href={section("ask").href}>Ask the AI Tool how they differ</ActionLink>
        </nav>
      </div>
    </div>
  );
}
