import { makeRace, makeCandidate, makeFiling } from "../fixtures/factories";
import { MemoryVoterRepository } from "../../src/lib/data/memory-repository";

export async function seededRepository() {
  const repo = new MemoryVoterRepository();
  const california = { cycle: 2026, state: "CA" };
  const races = [
    makeRace({ ...california, raceId: "2026-senate-CA", office: "senate", title: "U.S. Senate, California", jurisdiction: "California" }),
    makeRace({
      ...california, raceId: "2026-house-CA-07", office: "house", district: "07",
      title: "U.S. House California 07", jurisdiction: "California 7",
    }),
    makeRace({ raceId: "2028-president", office: "president", cycle: 2028, title: "President" }),
  ];
  for (const race of races) await repo.upsertRace(race);
  for (const candidate of [
    { candidateId: "S0CA00123", displayName: "Ada Klein", partyAffiliation: "REP" },
    { candidateId: "S0CA00999", displayName: "Zoe Nguyen", partyAffiliation: "DEM" },
  ]) await repo.upsertCandidate(makeCandidate(candidate));
  for (const [filingId, fecLoadTimestamp] of [["100", "2026-10-01 00:00:00"], ["200", "2026-10-20 00:00:00"]]) {
    await repo.upsertFiling(makeFiling({ filingId, fecLoadTimestamp }));
  }
  return repo;
}
