import data from "../../../data/us-governors.json";

/**
 * The 50 sitting state governors. Built by scripts/build-us-governors.py from the
 * National Governors Association (NGA) governor pages, then checked against each
 * governor's official state page and Wikipedia's list of current governors.
 * A null field is a gap: no source gave it, so nothing is filled in.
 */

export type GovernorSource = { title: string; url: string };

export type Governor = {
  state: string;
  stateName: string;
  office: "Governor";
  name: string | null;
  party: string | null;
  /** Start of the current term (ISO date), from NGA. */
  termStart: string | null;
  /** Start of the unbroken run of terms ending in the current one (ISO date). */
  inOfficeSince: string | null;
  /** Calendar year the current term is scheduled to end. */
  termEndsYear: number | null;
  /** Which checks the row passed: nga, official-site, wikipedia. */
  verifiedBy: string[];
  sources: GovernorSource[];
  partyNote?: string;
};

type GovernorsFile = {
  asOf: string;
  retrievedAt: string;
  source: string;
  sourceUrl: string;
  checks: Record<string, string>;
  note: string;
  governors: Governor[];
};

const file = data as unknown as GovernorsFile;

export const GOVERNORS_AS_OF = file.asOf;
export const GOVERNORS_RETRIEVED_AT = file.retrievedAt;
export const GOVERNORS_SOURCE = { name: file.source, url: file.sourceUrl };
export const GOVERNORS_NOTE = file.note;

export function governors(): readonly Governor[] {
  return file.governors;
}

export function governorOf(stateCode: string): Governor | null {
  const code = stateCode.trim().toUpperCase();
  return file.governors.find((row) => row.state === code) ?? null;
}

/** A governor row with a name and a party is a record; a row with a gap is not. */
export function hasGovernorRecord(row: Governor | null): row is Governor & { name: string; party: string } {
  return row != null && row.name != null && row.party != null;
}
