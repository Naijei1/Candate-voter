import { Chip, TextLink } from "@/components/ui";
import { type StateSection } from "@/components/tv/StateExplorer";
import { enabledStates } from "@/lib/model";
import { expectedContests } from "@/lib/stateContests";

export function senateContests() {
  return enabledStates()
    .flatMap((state) => expectedContests(state).filter((race) => race.office === "senate").map((race) => ({ raceId: race.raceId, name: state.name, slug: state.slug })))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function SenateRaces() {
  const races = senateContests();
  return (
    <ul className="flex flex-wrap gap-3 p-0 my-4" role="list">
      {races.map((race) => (
        <li key={race.raceId}>
          <Chip href={`/races/${race.raceId}`}>{race.name}</Chip>
        </li>
      ))}
    </ul>
  );
}

function directoryHref(slug: string, code: string, to?: StateSection) {
  if (!to) return `/states/${slug}`;
  if (code === "KY" && to === "local") return `/states/${slug}?view=local#local`;
  return `/states/${slug}#${to}`;
}

export function StateDirectory({ to }: { to?: StateSection }) {
  const states = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <ul className="flex flex-wrap gap-3 p-0 my-4" role="list">
      {states.map((state) => (
        <li key={state.code}>
          <TextLink href={directoryHref(state.slug, state.code, to)}>
            {state.name} · {state.houseDistricts} House {state.houseDistricts === 1 ? "seat" : "seats"}
          </TextLink>
        </li>
      ))}
    </ul>
  );
}
