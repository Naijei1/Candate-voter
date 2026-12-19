import type { FederalOffice } from "../types";

export const TABLE_KEYS = { partition: "pk", sort: "sk" } as const;

export const GSI1 = { name: "gsi1", partition: "gsi1pk", sort: "gsi1sk" } as const;

export const ENTITY_META_SK = "META";
export const FILING_SK_PREFIX = "FILING#";
export const INGEST_PK = "INGEST#F2";
export const INGEST_SK = "WATERMARK";
export const TOTALS_INGEST_PK = "INGEST#FEC_TOTALS";
export const CORRECTION_PK_PREFIX = "CORRECTION#";
export const CORRECTIONS_GSI_PK = "CORRECTIONS";

export function correctionGsiSk(createdAt: string, correctionId: string): string {
  return `${createdAt}#${correctionId}`;
}

export function racePk(raceId: string): string {
  return `RACE#${raceId}`;
}

export function candidatePk(candidateId: string): string {
  return `CAND#${candidateId}`;
}

export function filingSk(filingId: string): string {
  return `${FILING_SK_PREFIX}${filingId}`;
}

export function cycleGsiPk(cycle: number): string {
  return `CYCLE#${cycle}`;
}

export function raceGsiSk(input: {
  office: FederalOffice;
  state: string | null;
  district: string | null;
  raceId: string;
}): string {
  const state = input.state ?? "US";
  const district = input.district ?? "00";
  return `${input.office}#${state}#${district}#${input.raceId}`;
}

export function candidateGsiSk(candidateId: string): string {
  return `CAND#${candidateId}`;
}

export const entityKeys = {
  race: (id: string) => ({ pk: racePk(id), sk: ENTITY_META_SK } as const),
  candidate: (id: string) => ({ pk: candidatePk(id), sk: ENTITY_META_SK } as const),
  filing: (candidateId: string, filingId: string) => ({ pk: candidatePk(candidateId), sk: filingSk(filingId) }),
};
