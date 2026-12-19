import { Button } from "@/components/ui";
import { buildMetadata } from "@/lib/seo";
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

export const metadata = buildMetadata("My races", "/ballot");

function RaceSet({ race }: { race: RaceView }) {
  const pair = defaultPair(race);
  const id = `g-${race.raceId}`;
  return (
    <section className="gset" aria-labelledby={id}>
      <div className="sec-head">
        <div>
          <h2 id={id} className="sec-t">
            {race.title}
          </h2>
          {race.subtitle ? <p className="sec-sub">{race.subtitle}</p> : null}
        </div>
        <Link className="viewall" href={`/races/${race.raceId}`}>
          Race page
          <Icon name="right" size="sm" />
        </Link>
      </div>
      <RaceCards race={race} />
      <p className="gset-a">
        {pair ? (
          <Button variant="secondary" href={`/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}`}>
            Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}
          </Button>
        ) : null}
        <Link className="gset-m" href={`/races/${race.raceId}?tab=money`}>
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
    <div className="wrap page-root">
      <h1 className="t-h1 pt">My races</h1>
      <CountyGuide viewBox={map.viewBox} stateName={state.name} quick={state.quickCounties} summary={<ElectionNote />} counties={map.counties.map(({ fips, name, d, districts, clerkUrl }) => ({ fips, name, d, districts, clerkUrl }))} sets={sets} />
      <p className="sec-sub pt-sub page-f">
        U.S. Senate and House races only. <WhereToVote />
      </p>
    </div>
  );
}
