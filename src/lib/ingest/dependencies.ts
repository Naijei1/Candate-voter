import { numberFromEnv } from "@/lib/core/env";
import { createDynamoRepository } from "../data/repository";
import { candidateStatesFromEnv } from "../data/states";
import { FecClient, fecApiKeyFromEnv, fecHourlyLimitFromEnv } from "../fec/client";

export function ingestDependencies(defaultDelay: number) {
  let repo: ReturnType<typeof createDynamoRepository> | undefined;
  return () => {
    repo ??= createDynamoRepository();
    const fec = new FecClient({
      apiKey: fecApiKeyFromEnv(),
      baseUrl: process.env.FEC_API_BASE_URL,
      minDelayMs: numberFromEnv(process.env.FEC_MIN_DELAY_MS) ?? defaultDelay,
      hourlyLimit: fecHourlyLimitFromEnv(),
    });
    return { repo, fec, states: candidateStatesFromEnv() };
  };
}
