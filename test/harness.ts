import test from "node:test";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import type { Candidate, Race } from "../src/lib/types";
import assert from "node:assert/strict";

export { makeRace, makeCandidate, makeFiling } from "./fixtures/factories";

export function cases<const T>(
  name: string,
  rows: readonly T[],
  run: (row: T) => void | Promise<void>,
) {
  for (const row of rows) test(`${name} ${JSON.stringify(row)}`, () => run(row));
}

export const memoryRepo = () => new MemoryVoterRepository();
export { MemoryVoterRepository };
export { seededRepository } from "./helpers/repo";

export function toolContext(now: Date) {
  return { repo: memoryRepo(), env: {}, now, root: "https://voter.example" };
}

export async function withRepo(races: Race[] = [], candidates: Candidate[] = []) {
  const repo = memoryRepo();
  for (const race of races) await repo.upsertRace(race);
  for (const candidate of candidates) await repo.upsertCandidate(candidate);
  return repo;
}

export function callRoute<T extends unknown[]>(
  handler: (request: Request, ...args: T) => Promise<Response>,
  { path, token, query }: { path: string; token?: string; query?: Record<string, string> },
  ...args: T
) {
  const url = new URL(path, "https://voter.example");
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return handler(new Request(url, { headers }), ...args);
}

export function checkFields<T extends object>(actual: T, expected: Partial<T>) {
  for (const key of Object.keys(expected) as (keyof T)[]) assert.equal(actual[key], expected[key], String(key));
}
