import { ExtLink } from "@/components/tv/ExtLink";
import { TextLink } from "@/components/ui";
import type { FederalStateConfig } from "@/lib/model";
import { expectedContests, fecStateSearchUrl } from "@/lib/stateContests";

export function FilingsFallback({ state }: { state: FederalStateConfig }) {
  return (
    <div className="grid gap-3">
      <p>We couldn’t load {state.name}’s FEC filings. Open a race to try again, or search the FEC.</p>
      <ul className="grid gap-2 md:grid-cols-2" role="list">
        {expectedContests(state).map((race) => (
          <li key={race.raceId}>
            <TextLink href={`/races/${race.raceId}`}>{race.title}</TextLink>
          </li>
        ))}
      </ul>
      <ExtLink href={fecStateSearchUrl(state)} icon>
        Search {state.name} candidates at the FEC
      </ExtLink>
    </div>
  );
}
