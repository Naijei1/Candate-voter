import { isBogusAtLargeContest } from "./data/at-large";
import { houseScoreSentence, senateScoreSentence } from "./copy";
import { FORM2_SCOPE_NOTE, houseCoverageForRaces, raceHasCandidates } from "./data/coverage";
import { OFFICE_ORDER } from "./races";
import type { Race } from "./types";

const RACE_ID =
  /^(\d{4})-(president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})$/;

const MAX_RACE_IDS = 80;

export function spotlightRaces(races: readonly Race[]): Race[] {
  const stored = races.filter((race) => raceHasCandidates(race));
  const picks: Race[] = [];
  const president = freshest(stored.filter((race) => race.office === "president"));
  const senate = freshest(stored.filter((race) => race.office === "senate"));
  const house = freshest(stored.filter((race) => race.office === "house"));
  if (president) picks.push(president);
  if (senate) picks.push(senate);
  if (house) picks.push(house);
  if (picks.length >= 3) return picks.slice(0, 3);

  const used = new Set(picks.map((race) => race.raceId));
  const rest = stored.filter((race) => !used.has(race.raceId)).sort(byFreshest);
  for (const race of rest) {
    if (picks.length >= 3) break;
    picks.push(race);
  }
  return picks;
}

export function stateRaces(races: readonly Race[], postal: string): Race[] {
  return races
    .filter(
      (race) =>
        race.state === postal && race.office !== "president" && !isBogusAtLargeContest(race),
    )
    .sort((a, b) => {
      const byOffice = OFFICE_ORDER.indexOf(a.office) - OFFICE_ORDER.indexOf(b.office);
      if (byOffice !== 0) return byOffice;
      const byDistrict = (a.district ?? "").localeCompare(b.district ?? "");
      if (byDistrict !== 0) return byDistrict;
      return a.raceId.localeCompare(b.raceId);
    });
}

export function presidentialRace(races: readonly Race[]): Race | null {
  const matches = races.filter((race) => race.office === "president");
  if (matches.length === 0) return null;
  return [...matches].sort(byFreshest)[0] ?? null;
}

export type StateCoverage = {
  empty: boolean;
  lines: string[];
  scopeNote: string;
};

export type StateScoreboard = {
  senateFilings: number;
  districtsWithFilings: number;
  districtsTotal: number;
  filingsSoFarOnly: true;
};

export function senateCandidateCount(
  races: readonly Pick<Race, "office" | "raceId" | "empty">[],
  countFor: (raceId: string) => number | null | undefined,
): number | null {
  const senate = races.filter((race) => race.office === "senate");
  if (senate.length === 0) return 0;
  let total = 0;
  for (const race of senate) {
    if (race.empty === true) continue;
    const count = countFor(race.raceId);
    if (count == null) return null;
    total += count;
  }
  return total;
}

export function stateScoreboard(
  races: readonly Race[],
  postal: string,
  cycle?: number,
): StateScoreboard {
  const local = stateRaces(races, postal);
  const senateFilings = local.filter(
    (race) => race.office === "senate" && raceHasCandidates(race),
  ).length;
  const cycles =
    cycle != null
      ? [cycle]
      : [
          ...new Set(
            races.flatMap((race) => (race.cycle != null && race.cycle > 0 ? [race.cycle] : [])),
          ),
        ];
  const row = houseCoverageForRaces(races, cycles, postal).find((item) => item.state === postal);
  return {
    senateFilings,
    districtsWithFilings: row?.districtsWithFilings ?? 0,
    districtsTotal: row?.districtsTotal ?? 0,
    filingsSoFarOnly: true,
  };
}

export function stateCoverage(races: readonly Race[], postal: string, cycle?: number): StateCoverage {
  const board = stateScoreboard(races, postal, cycle);
  const lines: string[] = [];
  if (board.senateFilings > 0) lines.push(`${senateScoreSentence(board.senateFilings)}.`);
  if (board.districtsTotal > 0 || board.districtsWithFilings > 0) {
    lines.push(`${houseScoreSentence(board.districtsWithFilings, board.districtsTotal)}.`);
  }
  return {
    empty: board.senateFilings === 0 && board.districtsWithFilings === 0,
    lines,
    scopeNote: FORM2_SCOPE_NOTE,
  };
}

export function filingCoverageLabel(races: readonly Race[], postal: string, cycle?: number): string {
  const coverage = stateCoverage(races, postal, cycle);
  if (coverage.lines.length === 0) return `No filings yet. ${coverage.scopeNote}`;
  return `${coverage.lines.join(" ")} ${coverage.scopeNote}`;
}

export function houseCoverageLine(
  races: readonly Race[],
  cycle: number,
  state: string | null,
): string | null {
  const rows = houseCoverageForRaces(races, [cycle], state);
  const row = state ? rows.find((item) => item.state === state) : rows.find((item) => item.state === null);
  if (!row) return null;
  if (row.districtsTotal > 0 || row.districtsWithFilings > 0) {
    return `${houseScoreSentence(row.districtsWithFilings, row.districtsTotal)}.`;
  }
  return null;
}

export function statesWithRaces(races: readonly Race[]): string[] {
  return [
    ...new Set(
      races
        .filter((race) => raceHasCandidates(race))
        .map((race) => race.state)
        .filter((state): state is string => state != null && state.length > 0),
    ),
  ].sort();
}

export function parseRaceIds(
  values: readonly string[],
): { ok: true; ids: string[] } | { ok: false; error: string } {
  if (values.length === 0) return { ok: false, error: "No races were requested." };
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const id = value.trim();
    const match = RACE_ID.exec(id);
    if (!match) return { ok: false, error: "A race id was not recognized." };
    const year = Number(match[1]);
    if (year < 1980 || year > 2100) {
      return { ok: false, error: "A race id was not recognized." };
    }
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length > MAX_RACE_IDS) {
      return { ok: false, error: "Too many races were requested." };
    }
  }
  return { ok: true, ids };
}

function freshest(races: readonly Race[]): Race | null {
  if (races.length === 0) return null;
  return [...races].sort(byFreshest)[0] ?? null;
}

function byFreshest(a: Race, b: Race): number {
  const byTime = (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
  if (byTime !== 0) return byTime;
  return a.raceId.localeCompare(b.raceId);
}
