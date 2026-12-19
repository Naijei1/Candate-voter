import { defineIngest } from "./define-ingest";
import { includesCandidateState } from "../data/states";
import { presidentialPersonKey } from "../data/dedupe";
import { mapForm2Filing, normalizeLoadTimestamp } from "../fec/map-form2";
import type { FecClient } from "../fec/client";
import { nextWatermark, notBefore } from "./watermark";
import type { VoterRepository } from "../data/repository";
import type { Candidate, Filing, IngestWatermark } from "../types";

export type IngestLogger = {
  info: (message: string, extra?: Record<string, unknown>) => void;
  error: (message: string, extra?: Record<string, unknown>) => void;
};

export type IngestSummary = {
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  pagesFetched: number;
  filingsSeen: number;
  filingsUpserted: number;
  candidatesApplied: number;
  candidatesKeptNewer: number;
  racesTouched: number;
  cyclesTouched: number[];
  skipped: number;
  skipReasons: Record<string, number>;
  watermark: string | null;
  stoppedBecause: "complete" | "max_pages";
};

export type RunIngestOptions = {
  repo: VoterRepository;
  fec: Pick<FecClient, "iterateForm2">;
  now?: () => Date;
  maxPages?: number;
  perPage?: number;
  states?: ReadonlySet<string>;
  minLoadTimestamp?: string | null;
  resetWatermark?: boolean;
  dryRun?: boolean;
  logger?: IngestLogger;
};

export async function runIngest(options: RunIngestOptions): Promise<IngestSummary> {
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? consoleLogger();
  const startedAt = now().toISOString();
  const stored = options.resetWatermark ? null : await options.repo.getWatermark();
  const storedCursor = stored?.lastLoadTimestamp ?? null;
  let cursor =
    options.minLoadTimestamp !== undefined
      ? options.minLoadTimestamp
      : storedCursor;

  const skipReasons: Record<string, number> = {};
  const races = new Set<string>();
  const cycles = new Set<number>();
  let pagesFetched = 0;
  let filingsSeen = 0;
  let filingsUpserted = 0;
  let candidatesApplied = 0;
  let candidatesKeptNewer = 0;
  let skipped = 0;
  let stoppedBecause: IngestSummary["stoppedBecause"] = "complete";

  const perPage = options.perPage ?? 100;
  const seenPerson = new Map<string, string>();

  try {
    let retrievedAt = "";
    let timestamps: string[] = [];
    await defineIngest({
      pages: options.fec.iterateForm2({ minLoadTimestamp: cursor, perPage, maxPages: options.maxPages }),
      maxPages: options.maxPages,
      rows(page, metrics) {
        pagesFetched = metrics.pages;
        retrievedAt = now().toISOString();
        timestamps = [];
        return page.results;
      },
      async writeBatch(batch) {
        for (const row of batch) {
          filingsSeen += 1;
          const normalized = normalizeLoadTimestamp(row.load_timestamp);
          if (normalized) timestamps.push(normalized);

          const mapped = mapForm2Filing(row, { retrievedAt });
          if (!mapped.ok) {
            skipped += 1;
            skipReasons[mapped.reason] = (skipReasons[mapped.reason] ?? 0) + 1;
            continue;
          }

          if (!includesCandidateState(options.states, mapped.race.state)) {
            skipped += 1;
            skipReasons.state_filtered = (skipReasons.state_filtered ?? 0) + 1;
            continue;
          }

          const identity = await assignPresidentialIdentity(
            options.repo,
            mapped.candidate,
            mapped.filing,
            seenPerson,
          );
          await options.repo.upsertRace(mapped.race);
          races.add(mapped.race.raceId);
          if (mapped.race.cycle != null) cycles.add(mapped.race.cycle);
          const candidateResult = await options.repo.upsertCandidate(identity.candidate);
          if (candidateResult === "applied") candidatesApplied += 1;
          else candidatesKeptNewer += 1;
          await options.repo.upsertFiling(identity.filing);
          filingsUpserted += 1;
        }
      },
      async checkpoint(page) {
        cursor = nextWatermark({
          current: cursor,
          timestamps,
          pageIsFull: page.results.length >= page.perPage,
        });
        const persistedCursor = notBefore(storedCursor, cursor);

        await options.repo.saveWatermark(
          watermarkBody({
            cursor: persistedCursor,
            now: retrievedAt,
            status: "running",
            error: null,
            pagesFetched,
            filingsUpserted,
            skipped,
          }),
        );

        logger.info("ingest page stored", {
          page: page.page,
          pages: page.pages,
          rows: page.results.length,
          watermark: persistedCursor,
          dryRun: options.dryRun ?? false,
        });

        const hitCap = options.maxPages != null && pagesFetched >= options.maxPages;
        if (hitCap && page.results.length >= page.perPage) {
          stoppedBecause = "max_pages";
        }
      },
    });

    const finishedAt = now().toISOString();
    const persistedCursor = notBefore(storedCursor, cursor);
    await options.repo.saveWatermark(
      watermarkBody({
        cursor: persistedCursor,
        now: finishedAt,
        status: "success",
        error: null,
        pagesFetched,
        filingsUpserted,
        skipped,
      }),
    );

    return {
      dryRun: options.dryRun ?? false,
      startedAt,
      finishedAt,
      pagesFetched,
      filingsSeen,
      filingsUpserted,
      candidatesApplied,
      candidatesKeptNewer,
      racesTouched: races.size,
      cyclesTouched: [...cycles].sort((a, b) => a - b),
      skipped,
      skipReasons,
      watermark: persistedCursor,
      stoppedBecause,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed";
    const persistedCursor = notBefore(storedCursor, cursor);
    logger.error("ingest failed", {
      message,
      watermark: persistedCursor,
      pagesFetched,
    });
    try {
      await options.repo.saveWatermark(
        watermarkBody({
          cursor: persistedCursor,
          now: now().toISOString(),
          status: "error",
          error: message,
          pagesFetched,
          filingsUpserted,
          skipped,
        }),
      );
    } catch (saveError) {
      const saveMessage =
        saveError instanceof Error ? saveError.message : "cursor save failed";
      logger.error("failed to save ingest cursor", { message: saveMessage });
    }
    throw error;
  }
}

async function assignPresidentialIdentity(
  repo: VoterRepository,
  candidate: Candidate,
  filing: Filing,
  seenPerson: Map<string, string>,
): Promise<{ candidate: Candidate; filing: Filing }> {
  const key = presidentialPersonKey(candidate);
  if (!key) return { candidate, filing };
  const remembered = seenPerson.get(key);
  if (remembered) return retarget(repo, candidate, filing, remembered);
  const existing = await repo.listCandidatesForRace(candidate.raceId);
  const match = existing
    .filter((row) => presidentialPersonKey(row) === key)
    .sort((a, b) => a.candidateId.localeCompare(b.candidateId))[0];
  const keep = match?.candidateId ?? candidate.candidateId;
  seenPerson.set(key, keep);
  if (keep === candidate.candidateId) return { candidate, filing };
  return retarget(repo, candidate, filing, keep);
}

async function retarget(
  repo: VoterRepository,
  candidate: Candidate,
  filing: Filing,
  candidateId: string,
): Promise<{ candidate: Candidate; filing: Filing }> {
  const existing = await repo.getCandidate(candidateId);
  return {
    candidate: {
      ...candidate,
      candidateId,
      fecCandidateId: existing?.fecCandidateId ?? candidate.fecCandidateId,
    },
    filing: { ...filing, candidateId },
  };
}

function watermarkBody(input: {
  cursor: string | null;
  now: string;
  status: IngestWatermark["lastStatus"];
  error: string | null;
  pagesFetched: number;
  filingsUpserted: number;
  skipped: number;
}): IngestWatermark {
  return {
    source: "fec-efile-form2",
    lastLoadTimestamp: input.cursor,
    lastRunAt: input.now,
    lastStatus: input.status,
    lastError: input.error,
    pagesFetched: input.pagesFetched,
    filingsUpserted: input.filingsUpserted,
    skipped: input.skipped,
    updatedAt: input.now,
  };
}

function consoleLogger(): IngestLogger {
  return {
    info: (message, extra) => {
      console.log(JSON.stringify({ level: "info", message, ...extra }));
    },
    error: (message, extra) => {
      console.error(JSON.stringify({ level: "error", message, ...extra }));
    },
  };
}
