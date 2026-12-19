import { envText } from "@/lib/core/env";
import type { Race } from "../types";

const MIN_CYCLE = 1980;
const MAX_CYCLE = 2100;

export function parseCycle(value: string): number | null {
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed < MIN_CYCLE || parsed > MAX_CYCLE) {
    return null;
  }
  return parsed;
}

export function defaultCycles(now: Date = new Date()): number[] {
  const year = now.getUTCFullYear();
  const start = Math.max(MIN_CYCLE, year - 1);
  const end = Math.min(MAX_CYCLE, year + 6);
  const cycles: number[] = [];
  for (let cycle = start; cycle <= end; cycle += 1) {
    cycles.push(cycle);
  }
  return cycles;
}

export function cyclesFromEnv(
  env: Record<string, string | undefined> = process.env,
  now: Date = new Date(),
): number[] {
  const raw = envText(env.CANDATE_CYCLES);
  if (!raw) return defaultCycles(now);

  const cycles = new Set<number>();
  for (const part of raw.split(",")) {
    const parsed = parseCycle(part);
    if (parsed == null) continue;
    cycles.add(parsed);
  }
  return [...cycles].sort((a, b) => a - b);
}

export function resolveCycle(
  cycles: readonly number[],
  requested: string | undefined,
  now: Date = new Date(),
): number | null {
  if (cycles.length === 0) return null;
  const sorted = [...cycles].sort((a, b) => a - b);
  const parsed = requested == null ? null : parseCycle(requested);
  if (parsed != null && sorted.includes(parsed)) return parsed;
  const current = now.getUTCFullYear();
  if (sorted.includes(current)) return current;
  return sorted.reduce((best, year) => Math.abs(year - current) < Math.abs(best - current) ? year : best);
}

export function formatCycleList(cycles: readonly number[]): string {
  if (cycles.length === 0) return "none";
  const sorted = [...cycles].sort((a, b) => a - b);
  if (sorted.length === 1) return String(sorted[0]);
  const contiguous = sorted.every((year, index) => index === 0 || year === (sorted[index - 1] ?? year) + 1);
  if (contiguous) return `${sorted[0]}–${sorted[sorted.length - 1]}`;
  return sorted.join(", ");
}

function cycleFromRaceId(raceId: string): number | null {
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

export function regularSenateClass(cycle: number): 1 | 2 | 3 | null {
  if (parseCycle(String(cycle)) == null) return null;
  if (cycle % 6 === 2) return 1;
  if (cycle % 6 === 4) return 2;
  if (cycle % 6 === 0) return 3;
  return null;
}

const CLASS_STATES: Record<1 | 2 | 3, readonly string[]> = {
  1: [
    "AZ", "CA", "CT", "DE", "FL", "HI", "IN", "ME", "MD", "MA",
    "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NJ", "NM", "NY",
    "ND", "OH", "PA", "RI", "TN", "TX", "UT", "VT", "VA", "WA",
    "WV", "WI", "WY",
  ],
  2: [
    "AL", "AK", "AR", "CO", "DE", "GA", "ID", "IL", "IA", "KS",
    "KY", "LA", "ME", "MA", "MI", "MN", "MS", "MT", "NE", "NH",
    "NJ", "NM", "NC", "OK", "OR", "RI", "SC", "SD", "TN", "TX",
    "VA", "WV", "WY",
  ],
  3: [
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "FL", "GA", "HI",
    "ID", "IL", "IN", "IA", "KS", "KY", "LA", "MD", "MO", "NV",
    "NH", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "SC", "SD",
    "UT", "VT", "WA", "WI",
  ],
};

const CLASS_SETS: Record<1 | 2 | 3, ReadonlySet<string>> = {
  1: new Set(CLASS_STATES[1]),
  2: new Set(CLASS_STATES[2]),
  3: new Set(CLASS_STATES[3]),
};

export function statesInSenateClass(senateClass: 1 | 2 | 3): readonly string[] {
  return CLASS_STATES[senateClass];
}

export function senateSeatUp(state: string, cycle: number): boolean {
  const senateClass = regularSenateClass(cycle);
  if (senateClass == null) return false;
  return CLASS_SETS[senateClass].has(state);
}
