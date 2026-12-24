import { pageMeta, hasFullGuide, isStateCode, lastName, stateConfig, type FullStateConfig } from "@/lib/model";
import { notFound, permanentRedirect } from "next/navigation";
import { normalizeRegionId } from "@/lib/region";
import { PageShell } from "@/components/layout";
import { CountyGuide } from "@/components/tv/client/CountyGuide";
import { RaceSection } from "@/components/tv/RaceCard";
import { WhereToVote } from "@/components/tv/WhereToVote";
import { FollowButton } from "@/components/tv/client/Follow";
import { Button, Icon, NavigationLink as Link } from "@/components/ui";
import { allRaces, defaultPair, type RaceView } from "@/lib/view";
import { stateMap } from "@/lib/geo";
import type { Metadata } from "next";

export const revalidate = 3600;
type PageProps = { params: Promise<{ state: string }> };

function covered(raw: string): FullStateConfig | null {
  const code = normalizeRegionId("state", raw);
  if (!code || !isStateCode(code)) return null;
  const state = stateConfig(code);
  return hasFullGuide(state) ? state : null;
}

export function generateStaticParams() {
  return [{ state: "ky" }];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const state = covered((await params).state);
  return pageMeta({ title: "My races", path: state ? `/states/${state.slug}/ballot` : "/ballot" });
}

function RaceSet({ race }: { race: RaceView }) {
  const pair = defaultPair(race);
  return (
    <RaceSection race={race}>
      <p className="flex flex-wrap gap-3 items-center mt-4">
        {pair ? <Button variant="secondary" href={`/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}`}>Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}</Button> : null}
        <Link className="inline-flex items-center gap-2 min-h-11 font-semibold" href={`/races/${race.raceId}?tab=money`}><Icon name="money" size="sm" />Campaign money</Link>
        <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" />
      </p>
    </RaceSection>
  );
}

export default async function StateBallotPage({ params }: PageProps) {
  const raw = (await params).state;
  const state = covered(raw);
  if (!state) notFound();
  if (raw !== state.slug) permanentRedirect(`/states/${state.slug}/ballot`);
  const map = stateMap(state.code);
  const races = allRaces(state);
  const sets = Object.fromEntries(races.map((race) => [race.office === "senate" ? "senate" : String(Number(race.district)), <RaceSet key={race.raceId} race={race} />]));
  return (
    <PageShell title="My races">
      <CountyGuide viewBox={map.viewBox} stateName={state.name} quick={state.quickCounties} counties={map.counties.map(({ fips, name, d, x, y, districts, clerkUrl }) => ({ fips, name, d, x, y, districts, clerkUrl }))} sets={sets} />
      <p className="sec-sub flex flex-wrap items-center gap-3 page-f">U.S. Senate and House races only.</p>
      <WhereToVote className="page-f" state={state} />
    </PageShell>
  );
}
