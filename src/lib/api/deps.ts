import {
  createDynamoRepository,
  type VoterRepository,
} from "../data/repository";
import { readRacePartition, readWatermark } from "../data/read";
import type { ZipDistrictHit } from "../geo/zip-districts";

export type ApiRepository = Pick<
  VoterRepository,
  | "listRacesByCycle"
  | "getRace"
  | "listCandidatesForRace"
  | "getCandidate"
  | "listFilingsForCandidate"
  | "getWatermark"
>;

export type ApiDeps = {
  env: Record<string, string | undefined>;
  now?: Date;
  repository: () => ApiRepository;
  lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>;
};

export function liveApiDeps(
  env: Record<string, string | undefined> = process.env,
): ApiDeps {
  return {
    env,
    repository: () => {
      const repo = createDynamoRepository();
      return {
        listRacesByCycle: readRacePartition,
        getRace: repo.getRace.bind(repo),
        listCandidatesForRace: repo.listCandidatesForRace.bind(repo),
        getCandidate: repo.getCandidate.bind(repo),
        listFilingsForCandidate: repo.listFilingsForCandidate.bind(repo),
        getWatermark: readWatermark,
      };
    },
  };
}
