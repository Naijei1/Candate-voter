import type { CandidatePreview, RaceCandidatesResult } from "@/lib/landing/candidates";

export const CANDIDATE_LOAD_TIMEOUT_MS = 10_000;

export type CandidateCacheEntry =
  | { ok: true; candidates: CandidatePreview[] }
  | { ok: false };

export class CandidateLoadTimeout extends Error {
  constructor() {
    super("timeout");
    this.name = "CandidateLoadTimeout";
  }
}

type LoadCandidates = (raceIds: string[]) => Promise<RaceCandidatesResult>;

export async function loadCandidatesForRacesWithTimeout(
  raceIds: string[],
  options: {
    load: LoadCandidates;
    timeoutMs?: number;
    signal?: AbortSignal;
  },
): Promise<RaceCandidatesResult> {
  if (options.signal?.aborted) throw abortError();
  const timeoutMs = options.timeoutMs ?? CANDIDATE_LOAD_TIMEOUT_MS;
  const pending = Promise.resolve().then(() => options.load(raceIds));
  void pending.catch(() => {});

  try {
    return await withDeadline(pending, timeoutMs, options.signal);
  } catch (error) {
    if (isAbortError(error)) throw error;
    return {
      ok: false,
      error: error instanceof CandidateLoadTimeout ? "timeout" : "unavailable",
    };
  }
}

export function applyCandidateLoad(
  prev: ReadonlyMap<string, CandidateCacheEntry>,
  requestedIds: readonly string[],
  result: RaceCandidatesResult,
): Map<string, CandidateCacheEntry> {
  const next = new Map(prev);
  if (!result.ok) {
    for (const id of requestedIds) next.set(id, { ok: false });
    return next;
  }
  const returned = new Map(result.races.map((group) => [group.raceId, group]));
  for (const id of requestedIds) {
    const group = returned.get(id);
    if (!group || "error" in group) next.set(id, { ok: false });
    else next.set(id, { ok: true, candidates: group.candidates });
  }
  return next;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function withDeadline<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    let settled = false;
    const clock: { id?: ReturnType<typeof setTimeout> } = {};
    const finish = (settle: () => void) => {
      if (settled) return;
      settled = true;
      if (clock.id) clearTimeout(clock.id);
      signal?.removeEventListener("abort", onAbort);
      settle();
    };
    const onAbort = () => finish(() => reject(abortError()));
    clock.id = setTimeout(() => finish(() => reject(new CandidateLoadTimeout())), timeoutMs);
    signal?.addEventListener("abort", onAbort);
    promise.then(
      (value) => finish(() => resolve(value)),
      (error: unknown) => finish(() => reject(error)),
    );
  });
}

function abortError(): Error {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
}
