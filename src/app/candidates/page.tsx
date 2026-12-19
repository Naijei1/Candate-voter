import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import Link from "next/link";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { RaceCards } from "@/components/tv/RaceCard";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { stateConfig } from "@/lib/states";
import { allRaces } from "@/lib/tv/people";

export const metadata = pageMeta({ title: "Candidates", path: "/candidates" });
export const revalidate = 3600;

export default function CandidatesPage() {
  const state = stateConfig();
  const races = allRaces(state);
  return (
    <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { label: "Candidates" }]}
      title="Candidates"
    >
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">
        Everyone on {state.name}’s {state.cycle} U.S. Senate and House ballots.
      </p>
      {races.map((race) => (
        <section className="sec [margin-top:var(--sec-gap)]" key={race.raceId} aria-labelledby={`h-${race.raceId}`}>
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id={`h-${race.raceId}`} className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
                {race.title}
              </h2>
              {race.subtitle ? <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">{race.subtitle}</p> : null}
            </div>
            <Link className="viewall" href={`/races/${race.raceId}`}>
              View race
              <Icon name="right" size="sm" />
            </Link>
          </div>
          <RaceCards race={race} />
        </section>
      ))}
      <SourceFooter>
        Source:{" "}
        {KY_BALLOT_SOURCES.slice(0, 2).map((source, index) => (
          <span key={source.url}>
            {index ? "; " : ""}
            <ExtLink className="xl" href={source.url} icon>
              {source.name}
            </ExtLink>
          </span>
        ))}
      </SourceFooter>
    </PageShell>
  );
}
