import { partyCode, partyLabel } from "../format";
import type { Candidate, Race } from "../types";
import {
  canonicalDistrict,
  canonicalRaceId,
  houseContestJurisdiction,
  houseContestTitle,
  isListedHouseDistrict,
  raceIdAliases,
} from "./at-large";
import { collapseSamePerson, multiFilingNote, type CollapsedCandidate } from "./dedupe";
import { raceHasCandidates } from "./candidate-signal";
import { personFilingsForRow, type PersonFiling } from "./person-filings";
import { expectedRaceById } from "./expected-races";
import { normalizeFiledName, normalizePersonName } from "./names";

export type AlternateFiling = {
  candidateId: string;
  fecCandidateId: string | null;
  partyAffiliation: string | null;
  partyCode: string | null;
  partyLabel: string;
  sourceUrl: string | null;
};

export type PublicCandidate = Candidate & {
  partyCode: string | null;
  partyLabel: string;
  alternateFilings: AlternateFiling[];
  multiFilingNote: string | null;
  filings: PersonFiling[];
  writeIn: boolean;
  multiFiling: boolean;
};

type RaceLookup = {
  getRace(raceId: string): Promise<Race | null>;
  listCandidatesForRace(raceId: string): Promise<Candidate[]>;
};

export function cleanCandidate(candidate: Candidate): Candidate | null {
  const displayName =
    normalizePersonName(candidate.displayName) ??
    normalizePersonName(candidate.nameAsFiled);
  if (!displayName) return null;
  return {
    ...candidate,
    displayName,
    nameAsFiled: normalizeFiledName(candidate.nameAsFiled),
    partyAffiliation: partyCode(candidate.partyAffiliation),
    raceId: canonicalRaceId(candidate.raceId),
  };
}

export function presentCandidate(
  candidate: Candidate,
  alternates: readonly Candidate[] = alternateRows(candidate),
): PublicCandidate | null {
  const cleaned = cleanCandidate(candidate);
  if (!cleaned) return null;
  const code = partyCode(cleaned.partyAffiliation);
  const label = partyLabel(code, cleaned.partyLabel);
  const alternateFilings = alternates.flatMap((row) => {
    const next = cleanCandidate(row);
    return next ? [toAlternate(next)] : [];
  });
  const cleanedAlternates = alternates.flatMap((row) => {
    const next = cleanCandidate(row);
    return next ? [next] : [];
  });
  const filings = personFilingsForRow({
    candidateId: cleaned.candidateId,
    displayName: cleaned.displayName,
    fecCandidateId: cleaned.fecCandidateId,
    partyCode: code,
    partyLabel: label,
    raceId: cleaned.raceId,
    office: cleaned.office,
    alternateFilings,
  });
  return {
    ...cleaned,
    partyAffiliation: code,
    partyCode: code,
    partyLabel: label,
    alternateFilings,
    multiFilingNote: multiFilingNote(cleaned, cleanedAlternates),
    filings,
    writeIn: filings.some((filing) => filing.writeIn),
    multiFiling: filings.length > 1,
  };
}

export function displayedPartyLabels(candidate: PublicCandidate): string[] {
  const labels = [candidate.partyLabel, ...candidate.alternateFilings.map((row) => row.partyLabel)];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const label of labels) {
    if (seen.has(label)) continue;
    seen.add(label);
    unique.push(label);
  }
  return unique;
}

export function displayedPartyCodes(candidate: PublicCandidate): Array<string | null> {
  const codes = [candidate.partyCode, ...candidate.alternateFilings.map((row) => row.partyCode)];
  const seen = new Set<string>();
  const unique: Array<string | null> = [];
  for (const code of codes) {
    const key = code ?? "";
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(code);
  }
  return unique;
}

export function presentRace(race: Race): Race {
  if (race.office !== "house" || !race.state || !race.district) {
    const raceId = canonicalRaceId(race.raceId);
    return raceId === race.raceId ? race : { ...race, raceId };
  }
  const district = canonicalDistrict(race.state, race.district) ?? race.district;
  const raceId = canonicalRaceId(race.raceId);
  if (district === race.district && raceId === race.raceId) return race;
  return {
    ...race,
    raceId,
    district,
    title: houseContestTitle(race.state, district),
    jurisdiction: houseContestJurisdiction(race.state, district),
    sourceUrl: rewriteDistrictParam(race.sourceUrl, district),
  };
}

export function visibleRaces(races: readonly Race[]): Race[] {
  const best = new Map<string, { presented: Race; original: Race }>();
  for (const race of races) {
    const presented = presentRace(race);
    const current = best.get(presented.raceId);
    if (!current || preferRace(race, current.original)) {
      best.set(presented.raceId, { presented, original: race });
    }
  }
  return [...best.values()]
    .map((item) => item.presented)
    .filter((race) => listedContest(race))
    .sort((a, b) => a.raceId.localeCompare(b.raceId));
}

export async function loadVisibleRace(
  repo: Pick<RaceLookup, "getRace">,
  raceId: string,
): Promise<Race | null> {
  const ids = [...new Set([raceId, ...raceIdAliases(raceId)])];
  const rows: Race[] = [];
  for (const id of ids) {
    const row = await repo.getRace(id);
    if (row) rows.push(row);
  }
  if (rows.length === 0) return expectedRaceById(raceId);
  const preferred =
    rows.find((row) => row.district === "00") ??
    rows.find((row) => row.raceId === canonicalRaceId(row.raceId)) ??
    rows[0];
  if (!preferred) return null;
  const presented = presentRace(preferred);
  return listedContest(presented) ? presented : null;
}

export async function loadVisibleCandidates(
  repo: Pick<RaceLookup, "listCandidatesForRace">,
  raceId: string,
): Promise<Candidate[]> {
  const ids = raceIdAliases(canonicalRaceId(raceId));
  const groups = await Promise.all(ids.map((id) => repo.listCandidatesForRace(id)));
  const cleaned = groups.flat().flatMap((candidate) => {
    const next = cleanCandidate(candidate);
    return next ? [next] : [];
  });
  return sortByName(collapseSamePerson(cleaned));
}

export async function loadPublicCandidates(
  repo: Pick<RaceLookup, "listCandidatesForRace">,
  raceId: string,
): Promise<PublicCandidate[]> {
  const candidates = await loadVisibleCandidates(repo, raceId);
  return candidates.flatMap((candidate) => {
    const presented = presentCandidate(candidate);
    return presented ? [presented] : [];
  });
}

function listedContest(race: Race): boolean {
  if (race.office !== "house") return true;
  return isListedHouseDistrict(race.state, race.district);
}

function preferRace(next: Race, current: Race): boolean {
  const nextFiled = raceHasCandidates(next);
  const currentFiled = raceHasCandidates(current);
  if (nextFiled !== currentFiled) return nextFiled;
  const nextAtLarge = next.district === "00";
  const currentAtLarge = current.district === "00";
  if (nextAtLarge !== currentAtLarge) return nextAtLarge;
  return (next.updatedAt ?? "") > (current.updatedAt ?? "");
}

function sortByName<T extends Candidate>(candidates: readonly T[]): T[] {
  return [...candidates].sort((a, b) => {
    const byName = a.displayName.localeCompare(b.displayName, "en");
    if (byName !== 0) return byName;
    return a.candidateId.localeCompare(b.candidateId);
  });
}

function alternateRows(candidate: Candidate): Candidate[] {
  const extra = (candidate as CollapsedCandidate).alternateFilings;
  if (!Array.isArray(extra)) return [];
  return extra.filter((row) => row && typeof row.candidateId === "string" && typeof row.displayName === "string");
}

function toAlternate(candidate: Candidate): AlternateFiling {
  const code = partyCode(candidate.partyAffiliation);
  return {
    candidateId: candidate.candidateId,
    fecCandidateId: candidate.fecCandidateId,
    partyAffiliation: code,
    partyCode: code,
    partyLabel: partyLabel(code, candidate.partyLabel),
    sourceUrl: candidate.sourceUrl,
  };
}

function rewriteDistrictParam(sourceUrl: string | null, district: string): string | null {
  if (!sourceUrl) return null;
  try {
    const url = new URL(sourceUrl);
    if (url.searchParams.has("district")) url.searchParams.set("district", district);
    return url.toString();
  } catch {
    return sourceUrl;
  }
}
