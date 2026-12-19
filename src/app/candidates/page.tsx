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
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        Everyone on {state.name}’s {state.cycle} U.S. Senate and House ballots.
      </p>
      {races.map((race) => (
        <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]" key={race.raceId} aria-labelledby={`h-${race.raceId}`}>
          <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
            <div>
              <h2 id={`h-${race.raceId}`} className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
                {race.title}
              </h2>
              {race.subtitle ? <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">{race.subtitle}</p> : null}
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
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={source.url} icon>
              {source.name}
            </ExtLink>
          </span>
        ))}
      </SourceFooter>
    </PageShell>
  );
}
