import ballot from "../../content/ky-ballot.json";
import { houseContestJurisdiction, houseContestTitle } from "@/lib/data/at-large";
import { stateName } from "@/lib/data/states";
import { formatMoney } from "@/lib/finance/model";
import { stateConfig } from "@/lib/states";
import type { Candidate, Race } from "@/lib/types";

const KY = stateConfig("KY");

export const KY_BALLOT_CHECKED = "2026-11-03";

export const KY_BALLOT_SOURCES = [
  { name: KY.filings.name, url: KY.filings.href, note: "General election filings · Nov 3, 2026." },
  {
    name: "Clerk of the House",
    url: "https://clerk.house.gov/member_info/electionInfo/2026/120-nominations.pdf",
    note: "Published Oct 8, 2026.",
  },
  {
    name: "FEC",
    url: `https://www.fec.gov/data/candidates/?election_year=${KY.cycle}&state=${KY.code}`,
    note: "Campaign totals through Oct 14, 2026.",
  },
] as const;

export type KyFinance = {
  receipts: number;
  disbursements: number;
  cash: number | null;
  debts: number | null;
  coverageStart: string | null;
  coverageEnd: string;
  report: string;
  sourceLabel: "FEC candidate totals" | "FEC committee report";
  sourceUrl: string;
  committeeId: string | null;
};

export type KyPerson = {
  id: string;
  name: string;
  party: string;
  role: "nominee" | "write-in";
  fecCandidateId: string | null;
  alsoFecIds: string[];
  holdsOffice: boolean;
  finance: KyFinance | null;
};

export type KyRace = { raceId: string; note: string | null; people: KyPerson[]; };

const RACES = ballot as KyRace[];

export type BallotCard = {
  raceId: string;
  title: string;
  office: "senate" | "house";
  district: string | null;
  people: Array<{ id: string; name: string; party: string; line: string; raised: string | null }>;
};

export function ballotCards(): BallotCard[] {
  return RACES.map((race) => {
    const senate = race.raceId.includes("-senate-");
    const district = senate ? null : race.raceId.slice(-2);
    return {
      raceId: race.raceId,
      title: senate ? "U.S. Senate" : `U.S. House District ${Number(district)}`,
      office: senate ? "senate" : "house",
      district,
      people: [...race.people].sort((a, b) => a.name.localeCompare(b.name))
        .map((person) => ({
          id: person.id,
          name: person.name,
          party: person.party,
          line: person.role === "write-in" ? "Write-in" : person.holdsOffice ? "Holds this office now" : "On the November ballot",
          raised: person.finance ? formatMoney(person.finance.receipts) : null,
        })),
    };
  });
}

export function kyBallot(raceId: string): KyRace | null {
  return RACES.find((race) => race.raceId === raceId) ?? null;
}

export function kyPerson(id: string): { race: KyRace; person: KyPerson } | null {
  for (const race of RACES) {
    const person = race.people.find((row) => row.id === id || row.fecCandidateId === id || row.alsoFecIds.includes(id));
    if (person) return { race, person };
  }
  return null;
}

export function kyBallotIds(race: KyRace): Set<string> {
  return new Set(
    race.people.flatMap((person) => [person.fecCandidateId, person.id, ...person.alsoFecIds].filter((id): id is string => Boolean(id))),
  );
}

const BALLOT_LOADED_AT = "2026-11-03 23:59:59";
const BALLOT_UPDATED_AT = "2026-11-03T23:59:59.000Z";

export function kyBallotSeed(): { races: Race[]; candidates: Candidate[] } {
  const races = RACES.map((ballot) => raceRecord(ballot.raceId));
  const candidates = RACES.flatMap((ballot) => ballot.people.map((person) => candidateRecord(ballot.raceId, person)));
  return { races, candidates };
}

function raceRecord(raceId: string): Race {
  const senate = raceId.includes("-senate-");
  const district = senate ? null : raceId.slice(-2);
  return {
    raceId,
    office: senate ? "senate" : "house",
    cycle: 2026,
    state: "KY",
    district,
    title: senate ? `U.S. Senate, ${stateName("KY")}` : houseContestTitle("KY", district ?? "00"),
    jurisdiction: senate ? stateName("KY") : houseContestJurisdiction("KY", district ?? "00"),
    sourceUrl: KY_BALLOT_SOURCES[0].url,
    updatedAt: BALLOT_UPDATED_AT,
    electionStage: "general",
  };
}

function candidateRecord(raceId: string, person: KyPerson): Candidate {
  return {
    candidateId: person.id,
    raceId,
    displayName: person.name,
    nameAsFiled: person.name,
    office: raceId.includes("-senate-") ? "senate" : "house",
    partyAffiliation: affiliation(person.party),
    partyLabel: person.party,
    fecCandidateId: person.fecCandidateId,
    sourceUrl: person.fecCandidateId
      ? `https://www.fec.gov/data/candidate/${person.fecCandidateId}/`
      : KY_BALLOT_SOURCES[0].url,
    sourceLoadedAt: BALLOT_LOADED_AT,
    updatedAt: BALLOT_UPDATED_AT,
  };
}

function affiliation(party: string): string {
  if (party === "Republican Party") return "REP";
  if (party === "Democratic Party") return "DEM";
  if (party === "Independent") return "IND";
  if (party === "Libertarian Party") return "LIB";
  if (party === "Write-in") return "WRI";
  return "OTH";
}

export { dayLabel as calendarDay } from "@/lib/format";
