import { PageShell } from "@/components/page/PageShell";
import { pageMeta } from "@/lib/core/meta";
import { Button } from "@/components/ui";
import Link from "next/link";
import { CountyGuide } from "@/components/tv/client/Guide";
import { FollowButton } from "@/components/tv/client/Follow";
import { Icon } from "@/components/ui/Icon";
import { RaceCards } from "@/components/tv/RaceCard";
import { ElectionNote, WhereToVote } from "@/components/tv/Status";
import { stateMap } from "@/lib/geo/state-maps";
import { stateConfig } from "@/lib/states";
import { lastName } from "@/lib/tv/party";
import { allRaces, defaultPair, type RaceView } from "@/lib/tv/people";

export const metadata = pageMeta({ title: "My races", path: "/ballot" });

function RaceSet({ race }: { race: RaceView }) {
  const pair = defaultPair(race);
  const id = `g-${race.raceId}`;
  return (
    <section className="gset mt-[40px] [&_.crows]:mt-0" aria-labelledby={id}>
      <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
        <div>
          <h2 id={id} className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
            {race.title}
          </h2>
          {race.subtitle ? <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">{race.subtitle}</p> : null}
        </div>
        <Link className="viewall" href={`/races/${race.raceId}`}>
          Race page
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <RaceCards race={race} />
      <p className="flex flex-wrap gap-[12px] items-center mt-[16px]">
        {pair ? (
          <Button variant="secondary" href={`/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}`}>
            Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}
          </Button>
        ) : null}
        <Link className="inline-flex items-center gap-[6px] min-h-[44px] font-semibold" href={`/races/${race.raceId}?tab=money`}>
          <Icon name="money" size="sm" />
          Campaign money
        </Link>
        <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" />
      </p>
    </section>
  );
}

export default function BallotPage() {
  const state = stateConfig();
  const map = stateMap(state.code);
  const races = allRaces(state);
  const sets = Object.fromEntries(races.map((race) => [race.office === "senate" ? "senate" : String(Number(race.district)), <RaceSet key={race.raceId} race={race} />]));
  return (
    <PageShell
      title="My races"
    >
      <CountyGuide viewBox={map.viewBox} stateName={state.name} quick={state.quickCounties} summary={<ElectionNote />} counties={map.counties.map(({ fips, name, d, districts, clerkUrl }) => ({ fips, name, d, districts, clerkUrl }))} sets={sets} />
      <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch] pt-sub [&_.wtv]:min-h-[44px] flex flex-wrap items-center [gap:4px_16px] page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        U.S. Senate and House races only. <WhereToVote />
      </p>
    </PageShell>
  );
}
