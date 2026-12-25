import { StatePickerMap } from "@/components/tv/client/StatePickerMap";
import { stateRegions } from "@/lib/geo";
import { enabledStates } from "@/lib/model";
import { expectedContests } from "@/lib/stateContests";
import type { StateDestination } from "@/lib/stateDestinations";

export function senateContests() {
  return enabledStates()
    .flatMap((state) => expectedContests(state).filter((race) => race.office === "senate").map((race) => ({ raceId: race.raceId, name: state.name, slug: state.slug, code: state.code })))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function StateMap({ id, label, to, compact }: { id: string; label: string; to: StateDestination[]; compact?: boolean }) {
  const senate = senateContests().map(race => race.code);
  const views = to.map(key => key === "senate" ? { to: key, eligibleStates: senate } : { to: key });
  return <StatePickerMap mode="navigate" id={id} label={label} map={stateRegions()} views={views} compact={compact} />;
}
