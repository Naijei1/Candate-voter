import type { ApiRepository } from "@/lib/api/deps";
import { appendExpectedRaces } from "@/lib/data/expected-races";
import { logReadError } from "@/lib/data/read";
import { createDynamoRepository, runWithReadAbort } from "@/lib/data/repository";
import { loadPublicCandidates, visibleRaces } from "@/lib/data/view";
import { isFederalRaceIdFor, type StateConfig } from "@/lib/states";
import type { Race } from "@/lib/types";

/**
 * FEC Form 2 races for a state without the full guide. Read from the same
 * DynamoDB rows as `/api/v1`. Nothing here is written by hand: a race with no
 * stored filing is an empty stub, and a failed read is reported as missing.
 */

export type FederalCandidate = {
  id: string;
  name: string;
  /** Party name from the filing, e.g. "Democratic Party". Never a guess. */
  party: string;
  writeIn: boolean;
  fecUrl: string | null;
};

export type FederalRace = {
  raceId: string;
  office: "senate" | "house";
  /** Two digits, `00` at-large. Null for Senate. */
  district: string | null;
  title: string;
  candidates: FederalCandidate[];
  /** FEC election page. */
  sourceUrl: string | null;
  /** No Form 2 filing is stored for this contest yet. */
  empty: boolean;
};

export type FederalRecords =
  | { status: "ok"; races: FederalRace[]; refreshedAt: string | null }
  | { status: "missing" };

const READ_BUDGET_MS = 4_000;

export function federalRaceTitle(race: Pick<Race, "office" | "district">, stateName: string): string {
  if (race.office === "senate") return `U.S. Senate, ${stateName}`;
  const district = race.district ?? "00";
  return district === "00" ? `U.S. House at-large, ${stateName}` : `U.S. House District ${Number(district)}, ${stateName}`;
}

/** Senate first, then House districts in order. */
function raceOrder(a: FederalRace, b: FederalRace): number {
  if (a.office !== b.office) return a.office === "senate" ? -1 : 1;
  return (a.district ?? "").localeCompare(b.district ?? "");
}

export async function federalRecordsFor(
  state: StateConfig,
  options: { repository?: ApiRepository; cycle?: number; budgetMs?: number } = {},
): Promise<FederalRecords> {
  if (!options.repository && process.env.NEXT_PHASE === "phase-production-build") return { status: "missing" };
  const cycle = options.cycle ?? state.cycle;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.budgetMs ?? READ_BUDGET_MS);
  try {
    return await runWithReadAbort(controller.signal, async () => {
      const repo = options.repository ?? createDynamoRepository();
      const stored = visibleRaces(await repo.listRacesByCycle(cycle)).filter((race) => race.state === state.code);
      const listed = appendExpectedRaces(stored, [cycle], { state: state.code }).filter(
        (race) => race.state === state.code && (race.office === "senate" || race.office === "house") && isFederalRaceIdFor(state, race.raceId),
      );
      const races = await Promise.all(
        listed.map(async (race): Promise<FederalRace> => {
          const people = race.empty ? [] : await loadPublicCandidates(repo, race.raceId);
          return {
            raceId: race.raceId,
            office: race.office as "senate" | "house",
            district: race.office === "house" ? race.district ?? "00" : null,
            title: federalRaceTitle(race, state.name),
            candidates: people.map((person) => ({
              id: person.candidateId,
              name: person.displayName,
              party: person.partyLabel,
              writeIn: person.writeIn,
              fecUrl: person.sourceUrl && /^https:\/\//.test(person.sourceUrl) ? person.sourceUrl : null,
            })),
            sourceUrl: race.sourceUrl,
            empty: people.length === 0,
          };
        }),
      );
      const watermark = await repo.getWatermark().catch(() => null);
      return { status: "ok" as const, races: races.sort(raceOrder), refreshedAt: watermark?.updatedAt ?? null };
    });
  } catch (error) {
    logReadError("federalRecordsFor", error);
    return { status: "missing" };
  } finally {
    clearTimeout(timer);
  }
}

export async function federalRaceFor(state: StateConfig, raceId: string, repository?: ApiRepository): Promise<FederalRace | null | "missing"> {
  const cycle = Number(raceId.slice(0, 4));
  const records = await federalRecordsFor(state, { repository, cycle });
  if (records.status === "missing") return "missing";
  return records.races.find((race) => race.raceId === raceId) ?? null;
}
