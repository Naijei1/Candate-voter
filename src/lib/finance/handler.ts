import { ingestDependencies } from "../ingest/dependencies";
import { remainingMs } from "@/lib/core/async";
import { cyclesFromEnv } from "../data/cycles";
import { runTotalsIngest, type TotalsIngestSummary } from "./ingest";

export const TOTALS_TIME_RESERVE_MS = 60_000;

type LambdaContext = { getRemainingTimeInMillis?: () => number; };

const dependencies = ingestDependencies(0);

export async function handler(event: unknown = {}, context?: LambdaContext): Promise<TotalsIngestSummary> {
  void event;
  return runTotalsIngest({
    ...dependencies(),
    cycles: cyclesFromEnv(),
    shouldContinue: () => remainingMs(context, TOTALS_TIME_RESERVE_MS + 1) > TOTALS_TIME_RESERVE_MS,
  });
}
