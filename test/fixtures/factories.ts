import type { Race, Candidate, Filing } from "../../src/lib/types";

const updatedAt = "2026-10-26T05:00:00.000Z";

export function makeRace(partial: Pick<Race, "raceId" | "office" | "cycle" | "title"> & Partial<Race>): Race {
  return {
    state: null,
    district: null,
    jurisdiction: "United States",
    sourceUrl: "https://www.fec.gov/data/elections/",
    updatedAt,
    ...partial,
  };
}

export function makeCandidate(
  partial: Pick<Candidate, "candidateId" | "displayName"> & Partial<Candidate>,
): Candidate {
  return {
    raceId: "2026-senate-CA",
    nameAsFiled: null,
    office: "senate",
    partyAffiliation: "DEM",
    fecCandidateId: partial.candidateId,
    sourceUrl: "https://www.fec.gov/data/candidate/S0CA00123/",
    sourceLoadedAt: "2026-10-26 04:00:00",
    updatedAt,
    ...partial,
  };
}

export function makeFiling(partial: Pick<Filing, "filingId" | "fecLoadTimestamp"> & Partial<Filing>): Filing {
  return {
    candidateId: "S0CA00123",
    raceId: "2026-senate-CA",
    formType: "F2",
    fecFilingId: partial.filingId,
    imageNumber: null,
    filedAt: null,
    sourceUrl: "https://docquery.fec.gov/cgi-bin/forms/S0CA00123/1/",
    retrievedAt: updatedAt,
    updatedAt,
    ...partial,
  };
}

