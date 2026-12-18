import data from "../../../data/us-governors.json";

export type GovernorSource = { title: string; url: string };

export type Governor = {
  state: string;
  stateName: string;
  office: "Governor";
  name: string | null;
  party: string | null;
  termStart: string | null;
  inOfficeSince: string | null;
  termEndsYear: number | null;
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

export function hasGovernorRecord(row: Governor | null): row is Governor & { name: string; party: string } {
  return row != null && row.name != null && row.party != null;
}
