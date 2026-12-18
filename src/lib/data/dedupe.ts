import type { Candidate } from "../types";
import { partyCode, partyLabel } from "../format";
import { normalizePersonName } from "./names";

export function samePersonKey(
  candidate: Pick<Candidate, "raceId" | "displayName">,
): string | null {
  const tokens = personTokens(candidate.displayName);
  if (!tokens) return null;
  return `${candidate.raceId}|${tokens}`;
}

export function presidentialPersonKey(
  candidate: Pick<Candidate, "office" | "raceId" | "displayName">,
): string | null {
  if (candidate.office !== "president") return null;
  return samePersonKey(candidate);
}

export type CollapsedCandidate = Candidate & {
  alternateFilings: Candidate[];
};

export function collapseSamePerson(candidates: readonly Candidate[]): CollapsedCandidate[] {
  const groups = new Map<string, Candidate[]>();
  const passthrough: CollapsedCandidate[] = [];
  for (const candidate of candidates) {
    const key = samePersonKey(candidate);
    if (!key) {
      passthrough.push({ ...candidate, alternateFilings: [] });
      continue;
    }
    const group = groups.get(key);
    if (group) group.push(candidate);
    else groups.set(key, [candidate]);
  }
  const kept = [...passthrough];
  for (const group of groups.values()) {
    const keeper = pickKeeper(group);
    const alternateFilings = group
      .filter((candidate) => candidate.candidateId !== keeper.candidateId)
      .sort((a, b) => a.candidateId.localeCompare(b.candidateId));
    kept.push({ ...keeper, alternateFilings });
  }
  return kept;
}

export function dedupePresidential(candidates: readonly Candidate[]): Candidate[] {
  return collapseSamePerson(candidates);
}

export type SamePersonDuplicatePlan = {
  raceId: string;
  personKey: string;
  keep: string;
  drop: string[];
};

export type PresidentialDuplicatePlan = SamePersonDuplicatePlan;

export function planSamePersonDuplicates(
  candidates: readonly Candidate[],
): SamePersonDuplicatePlan[] {
  const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const key = samePersonKey(candidate);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(candidate);
    else groups.set(key, [candidate]);
  }
  const plans: SamePersonDuplicatePlan[] = [];
  for (const [personKey, group] of groups) {
    if (group.length < 2) continue;
    const keeper = pickKeeper(group);
    plans.push({
      raceId: keeper.raceId,
      personKey,
      keep: keeper.candidateId,
      drop: group
        .filter((candidate) => candidate.candidateId !== keeper.candidateId)
        .map((candidate) => candidate.candidateId)
        .sort((a, b) => a.localeCompare(b)),
    });
  }
  plans.sort((a, b) => a.personKey.localeCompare(b.personKey));
  return plans;
}

export function planPresidentialDuplicates(
  candidates: readonly Candidate[],
): PresidentialDuplicatePlan[] {
  return planSamePersonDuplicates(candidates.filter((candidate) => candidate.office === "president"));
}

export function multiFilingNote(keeper: Candidate, alternates: readonly Candidate[]): string | null {
  if (alternates.length === 0) return null;
  const byParty = new Map<string, string[]>();
  for (const row of [keeper, ...alternates]) {
    const label = partyLabel(partyCode(row.partyAffiliation), row.partyLabel);
    const id = row.fecCandidateId?.trim() || row.candidateId;
    const list = byParty.get(label) ?? [];
    if (!list.includes(id)) list.push(id);
    byParty.set(label, list);
  }
  const parts = [...byParty.entries()].map(([label, ids]) => `${label} (${ids.join(", ")})`);
  if (byParty.size > 1) {
    return `Parties filed under multiple FEC ids: ${parts.join("; ")}.`;
  }
  return `Filed under multiple FEC ids: ${parts.join("; ")}.`;
}

function pickKeeper(group: readonly Candidate[]): Candidate {
  return [...group].sort((a, b) => {
    const byLoad = (b.sourceLoadedAt ?? "").localeCompare(a.sourceLoadedAt ?? "");
    if (byLoad !== 0) return byLoad;
    return a.candidateId.localeCompare(b.candidateId);
  })[0] as Candidate;
}

export function personMatchKey(displayName: string): string | null {
  return personTokens(displayName);
}

function personTokens(displayName: string): string | null {
  const name = normalizePersonName(displayName);
  if (!name) return null;
  const tokens = name
    .toLowerCase()
    .split(/\s+/)
    .map((token) => token.replace(/[^a-z]/g, ""))
    .filter((token) => token.length >= 2);
  if (tokens.length < 2) return null;
  return tokens.join(" ");
}
