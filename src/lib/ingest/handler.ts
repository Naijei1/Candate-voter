import { ingestDependencies } from "../ingest/dependencies";
import { numberFromEnv } from "@/lib/core/env";
import { runIngest, type IngestSummary } from "./run";

export type IngestLambdaEvent = {
  maxPages?: number;
  perPage?: number;
  resetWatermark?: boolean;
  minLoadTimestamp?: string | null;
};

const dependencies = ingestDependencies(250);

export async function handler(
  event: IngestLambdaEvent = {},
): Promise<IngestSummary> {
  return runIngest({
    ...dependencies(),
    maxPages: event.maxPages ?? numberFromEnv(process.env.INGEST_MAX_PAGES),
    perPage: event.perPage ?? numberFromEnv(process.env.INGEST_PER_PAGE),
    resetWatermark: event.resetWatermark ?? false,
    minLoadTimestamp: event.minLoadTimestamp,
    dryRun: false,
  });
}
