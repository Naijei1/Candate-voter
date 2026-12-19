import { type ChatSource } from "./types";
import { isPostalState } from "../data/states";
import { type ZipDistrictHit } from "../geo/zip-districts";
import { type ApiRepository } from "../api/deps";
import { logReadError } from "../data/read";
import { type Race } from "../types";
import { canonicalUrl } from "./polish";

export function integer(value: unknown, key: string, min: number, max: number): { ok: true; value: number | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return { ok: false, message: `${key} must be an integer from ${min} to ${max}` };
  return { ok: true, value };
}

export function text(value: unknown, key: string): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 80) return { ok: false, message: `${key} must be a short, non-empty string` };
  return { ok: true, value: value.trim() };
}

export const MAX_SOURCES = 8;

export type ToolContext = {
  repo: ApiRepository;
  env: Record<string, string | undefined>;
  now: Date;
  root: string;
  cycle?: number;
  state?: string;
  zip?: string;
  lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>;
  raceId?: string;
  office?: Race["office"];
};

export type ToolOutput =
  | { ok: true; records: number; sources: ChatSource[]; snippets: string[]; content: Record<string, unknown>; }
  | { ok: false; unavailable: boolean; message: string };

export function ok(
  records: number,
  sources: ChatSource[],
  snippets: string[],
  content: Record<string, unknown>,
): ToolOutput { return { ok: true, records, sources: dedupeSources(sources).slice(0, MAX_SOURCES), snippets, content }; }

export function toolError(message: string): ToolOutput { return { ok: false, unavailable: false, message }; }

export function unavailable(operation: string, error: unknown): ToolOutput {
  logReadError(operation, error);
  return { ok: false, unavailable: true, message: "Filing records are unavailable." };
}

export function pageSource(title: string, url: string, asOf: string | null): ChatSource {
  return { title: title.trim() || "THE VOTE record", url, as_of: asOf?.trim() || "unknown" };
}

export function externalSource(title: string, url: string | null, asOf: string | null): ChatSource | null {
  if (!url || !/^https:\/\//i.test(url)) return null;
  return pageSource(title, url, asOf);
}

export function dedupeSources(sources: readonly ChatSource[], keyFor = canonicalUrl): ChatSource[] {
  const seen = new Set<string>();
  const unique: ChatSource[] = [];
  for (const source of sources) {
    const key = keyFor(source.url);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(source);
  }
  return unique;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function readState(value: unknown): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || !isPostalState(value.trim().toUpperCase())) {
    return { ok: false, message: "state must be a two-letter postal code" };
  }
  return { ok: true, value: value.trim().toUpperCase() };
}

export function readLimit(value: unknown, fallback: number, max: number): { ok: true; value: number } | { ok: false; message: string } {
  const limit = integer(value, "limit", 1, max);
  return limit.ok ? { ok: true, value: limit.value ?? fallback } : limit;
}

export function partyPhrase(record: Record<string, unknown>): string {
  const label = typeof record.partyLabel === "string" ? record.partyLabel.trim() : "";
  const fromCode = typeof record.partyCode === "string" ? record.partyCode.trim() : "";
  const fromAffiliation = typeof record.partyAffiliation === "string" ? record.partyAffiliation.trim() : "";
  const code = fromCode || fromAffiliation;
  if (label && code && label.toUpperCase() !== code.toUpperCase()) return `${label} (${code})`;
  return label || code || "Affiliation not reported";
}
