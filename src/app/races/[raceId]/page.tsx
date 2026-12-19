import { pageMeta } from "@/lib/core/meta";
import { loadRace } from "@/lib/tv/loaders";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasFullGuide, stateConfig, stateForFederalRaceId, type FederalStateConfig } from "@/lib/states";
import { federalRaceTitle } from "@/lib/tv/federal";
import { allRaces } from "@/lib/tv/people";
import { RaceGuide, FederalRacePage, raceShape } from "./RaceGuide";

export const revalidate = 3600;
export const runtime = "nodejs";

type PageProps = { params: Promise<{ raceId: string }> };

export function generateStaticParams() {
  return allRaces().map((race) => ({ raceId: race.raceId }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const raceId = (await params).raceId;
  const race = loadRace(raceId);
  const federal = race ? null : federalState(raceId);
  if (federal) {
    const title = federalRaceTitle(raceShape(raceId), federal.name);
    return pageMeta({
      path: `/races/${raceId}`,
      title,
      description: `People who filed FEC Form 2 for ${title}, and who holds the seat now.`,
    });
  }
  if (!race) return { title: "Race not found" };
  return pageMeta({
    title: `${race.title}, ${stateConfig().name}`,
    path: `/races/${race.raceId}`,
    description: `Everyone running for ${race.title} in ${stateConfig().name}, with sourced facts, positions and campaign money.`,
  });
}

function federalState(raceId: string): FederalStateConfig | null {
  const state = stateForFederalRaceId(raceId);
  return state && !hasFullGuide(state) && raceId.startsWith(`${state.cycle}-`) ? state : null;
}

export default async function RacePage({ params }: PageProps) {
  const raceId = (await params).raceId;
  const race = loadRace(raceId);
  if (!race) {
    const state = federalState(raceId);
    if (state) return <FederalRacePage raceId={raceId} state={state} />;
    notFound();
  }
  return <RaceGuide race={race} />;
}
