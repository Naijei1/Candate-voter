import { expectedRaceById, pageMeta, hasFullGuide, stateConfig, stateForFederalRaceId } from "@/lib/model"; import { loadRace, federalRaceTitle, allRaces } from "@/lib/view"; import { recordPage } from "@/app/recordPage";
import { RaceGuide } from "./RaceViews";
import { FederalRacePage, raceShape } from "./FederalRace";
export const revalidate = 3600;
function raceRecord(raceId: string) {
  const race = loadRace(raceId);
  if (race) return { race, raceId };
  const state = stateForFederalRaceId(raceId);
  return state && !hasFullGuide(state) && raceId.startsWith(`${state.cycle}-`) && expectedRaceById(raceId) ? { state, raceId } : null;
}
const { generateStaticParams, generateMetadata, Page } = recordPage("raceId",
  () => allRaces().map(race => race.raceId), raceRecord, "Race not found",
  ({ race, state, raceId }) => {
    if (race) return pageMeta({ title: `${race.title}, ${stateConfig().name}`, path: `/races/${race.raceId}`,
      description: `Everyone running for ${race.title} in ${stateConfig().name}, with sourced facts, positions and campaign money.` });
    const title = federalRaceTitle(raceShape(raceId), state.name);
    return pageMeta({ path: `/races/${raceId}`, title, description: `People who filed FEC Form 2 for ${title}, and who holds the seat now.` });
  },
  ({ race, state, raceId }) => race ? <RaceGuide race={race} /> : <FederalRacePage raceId={raceId} state={state} />);
export { generateStaticParams, generateMetadata, Page as default };
