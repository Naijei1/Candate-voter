import data from "../../../data/us-congressional-officeholders.json";
import { houseDistrictCodes, stateConfig, type StateCode } from "../states";
import type { CongressDataset, CongressMember } from "./legislators";
import { regularSenateClass } from "../data/senate-classes";

const DATASET = data as CongressDataset;

export const CONGRESS_SOURCE = {
  name: DATASET.source,
  href: DATASET.projectUrl,
  dataUrl: DATASET.sourceUrl,
  retrievedAt: DATASET.retrievedAt,
} as const;

export type Delegation = {
  state: StateCode;
  senators: CongressMember[];
  representatives: CongressMember[];
  /** Two-digit House district codes with no current member in the dataset. */
  vacantDistricts: string[];
};

function inTerm(member: CongressMember, instant: number): boolean {
  return instant >= Date.parse(`${member.termStart}T17:00:00Z`) && instant < Date.parse(`${member.termEnd}T17:00:00Z`);
}

export function allMembers(): readonly CongressMember[] {
  return DATASET.members;
}

/** Senators and representatives serving on `now`, per the last sync. */
export function delegationFor(state: StateCode, now = new Date()): Delegation {
  const instant = now.getTime();
  const members = DATASET.members.filter((member) => member.state === state && inTerm(member, instant));
  const senators = members.filter((member) => member.office === "senate");
  const representatives = members.filter((member) => member.office === "house");
  const seated = new Set(representatives.map((member) => districtCode(member)));
  const vacantDistricts = houseDistrictCodes(stateConfig(state)).filter((code) => !seated.has(code));
  return { state, senators, representatives, vacantDistricts };
}

/** `00` for an at-large seat, otherwise the two-digit district. */
export function districtCode(member: Pick<CongressMember, "district">): string {
  return String(member.district ?? 0).padStart(2, "0");
}

/** "U.S. Senator" or "U.S. Representative, District 3" or "U.S. Representative, at-large". */
export function seatLabel(member: Pick<CongressMember, "office" | "district">): string {
  if (member.office === "senate") return "U.S. Senator";
  return member.district ? `U.S. Representative, District ${member.district}` : "U.S. Representative, at-large";
}

/** The current member holding a seat, by the race id of that seat. */
export function memberForRace(raceId: string, now = new Date()): CongressMember[] {
  const match = /^\d{4}-(senate|house)-([A-Z]{2})(?:-(\d{2}))?$/.exec(raceId);
  if (!match) return [];
  const delegation = delegationFor(match[2] as StateCode, now);
  if (match[1] === "senate") {
    // One Senate contest is for one seat: keep the senator of the regular class on the ballot that year.
    const senateClass = regularSenateClass(Number(raceId.slice(0, 4)));
    const seat = senateClass == null ? [] : delegation.senators.filter((member) => member.senateClass === senateClass);
    return seat.length === 1 ? seat : delegation.senators;
  }
  return delegation.representatives.filter((member) => districtCode(member) === match[3]);
}

/** One member of the last sync by bioguide id. */
export function memberByBioguide(bioguide: string): CongressMember | null {
  return DATASET.members.find((member) => member.bioguide === bioguide) ?? null;
}
