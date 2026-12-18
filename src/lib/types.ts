export type FederalOffice = "president" | "senate" | "house";

export type Race = {
  raceId: string;
  office: FederalOffice;
  cycle: number | null;
  state: string | null;
  district: string | null;
  title: string;
  jurisdiction: string;
  sourceUrl: string | null;
  updatedAt: string | null;
  empty?: boolean;
  hasCandidates?: boolean;
  electionStage?: "primary" | "general" | "special" | "runoff" | null;
};

export type Candidate = {
  candidateId: string;
  raceId: string;
  displayName: string;
  nameAsFiled: string | null;
  office: FederalOffice;
  partyAffiliation: string | null;
  partyLabel?: string | null;
  fecCandidateId: string | null;
  sourceUrl: string | null;
  sourceLoadedAt: string | null;
  updatedAt: string | null;
};

export type Filing = {
  filingId: string;
  candidateId: string;
  raceId: string;
  formType: "F2";
  fecFilingId: string | null;
  imageNumber: string | null;
  filedAt: string | null;
  fecLoadTimestamp: string | null;
  sourceUrl: string | null;
  retrievedAt: string | null;
  updatedAt: string | null;
};

export type IngestWatermark = {
  source: "fec-efile-form2";
  lastLoadTimestamp: string | null;
  lastRunAt: string | null;
  lastStatus: "running" | "success" | "error";
  lastError: string | null;
  pagesFetched: number;
  filingsUpserted: number;
  skipped: number;
  updatedAt: string;
};
