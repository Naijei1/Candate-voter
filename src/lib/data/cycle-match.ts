import type { Race } from "../types";
import { parseCycle } from "./cycles";

export function cycleFromRaceId(raceId: string): number | null {
  const match = /^(\d{4})-/.exec(raceId.trim());
  if (!match?.[1]) return null;
  return parseCycle(match[1]);
}

export function raceMatchesCycle(
  race: Pick<Race, "raceId" | "cycle">,
  cycle: number,
): boolean {
  if (race.cycle != null && race.cycle !== cycle) return false;
  const fromId = cycleFromRaceId(race.raceId);
  if (fromId != null && fromId !== cycle) return false;
  return true;
}
