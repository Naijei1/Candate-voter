import { allMembers, memberForRace } from "../congress/officeholders";
import { normalizePersonName } from "../data/names";
import { loadPublicCandidates, type PublicCandidate } from "../data/view";
import { KY_FEDERAL_RACES, primaryResults } from "../site/certified-results";
import { kyBallot, kyBallotIds } from "../site/ky-ballot";
import type { ToolContext } from "./tools";

type Status = "nominee" | "write_in" | "lost_primary" | "withdrew" | "filed";

export function aliases(name: string) {
  const key = name.toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();
  const parts = key.split(" ");
  const names = new Set([key]);
  if (parts.length > 2) names.add(parts[0] + " " + parts.at(-1));
  const nickname = name.match(/["“]([^"”]+)["”]/)?.[1];
  if (nickname) names.add(nickname.toLowerCase() + " " + parts.at(-1));
  if (names.has("andy barr") || key === "garland hale barr") {
    names.add("garland hale barr");
    names.add("andy barr");
  }
  return names;
}

function nameIndex<T extends { name: string }>(people: readonly T[]) {
  const index = new Map<string, T[]>();
  for (const person of people) {
    for (const name of aliases(person.name)) {
      const entries = index.get(name) ?? [];
      entries.push(person);
      index.set(name, entries);
    }
  }
  return (subject: string) => [...new Set([...aliases(subject)].flatMap(name => index.get(name) ?? []))];
}

const membersNamed = nameIndex(allMembers());
const candidatesNamed = nameIndex(KY_FEDERAL_RACES.flatMap(id => kyBallot(id)?.people ?? []));

export function indexedPerson(subject: string, now: Date) {
  const members = membersNamed(subject).filter(m =>
    Date.parse(m.termStart + "T17:00Z") <= +now && +now < Date.parse(m.termEnd + "T17:00Z"));
  if (members.length) return members.length === 1 ? members[0] : undefined;
  const people = candidatesNamed(subject);
  return people.length === 1 ? people[0] : undefined;
}

export async function buildRoster(raceId: string, ctx: ToolContext, loaded?: PublicCandidate[]) {
  const ballot = kyBallot(raceId);
  const incumbents = memberForRace(raceId, ctx.now);
  const ids = ballot && kyBallotIds(ballot);
  const nominees = ballot?.people.map(p => ({
    displayName: p.name,
    candidateId: p.id,
    partyLabel: p.party,
    status: p.role === "nominee" ? "nominee" as const : "write_in" as const,
  })) ?? [];
  const names = new Set(nominees.flatMap(p => [...aliases(p.displayName)]));
  const losses = nameIndex(primaryResults(raceId).flatMap(r => r.candidates.filter(c => !c.winner)));
  function filingStatus(person: PublicCandidate): Status {
    if ("status" in person && person.status === "withdrew") return "withdrew";
    if (losses(person.displayName).length) return "lost_primary";
    return person.writeIn ? "write_in" : "filed";
  }
  const filings = (loaded ?? await loadPublicCandidates(ctx.repo, raceId))
    .filter(p => !ids?.has(p.fecCandidateId ?? p.candidateId) && ![...aliases(p.displayName)].some(n => names.has(n)))
    .map(p => ({
      ...p,
      displayName: normalizePersonName(p.displayName) ?? p.displayName,
      status: filingStatus(p),
    }));
  const candidates = ballot ? nominees : filings;
  const coverage = ballot ? "complete" : filings.length ? "fec_only" : incumbents.length ? "officeholder_only" : "none";
  return { candidates, otherFilings: ballot ? filings : [], incumbents, coverage };
}
