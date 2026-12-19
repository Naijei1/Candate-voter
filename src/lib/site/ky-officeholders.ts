import { inTerm } from "../congress/term";
import data from "../../../data/ky-congressional-officeholders.json";
import { resultCandidateMatches } from "@/lib/site/certified-results";

export const KY_CONGRESSIONAL_ROSTER_SOURCE = data[0].sourceUrl;

export function currentKentuckyOfficeholders(now = new Date()) { const instant = now.getTime(); return data.filter(member => inTerm(member, instant)); }

function currentOfficeFor(candidateId: string, name?: string) { return currentKentuckyOfficeholders().find((person) => person.fecIds.includes(candidateId) || Boolean(name && resultCandidateMatches(person, { name }))); }

export function shownName(legalName: string, candidateId?: string): string {
  const office = currentOfficeFor(candidateId ?? "", legalName);
  if (!office || office.name === legalName) return legalName;
  const legal = nameTokens(legalName);
  const common = nameTokens(office.name);
  if (common.length > 0 && common.length < legal.length && common.every((token) => legal.includes(token))) return office.name;
  return legalName;
}

function nameTokens(name: string): string[] { return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); }
