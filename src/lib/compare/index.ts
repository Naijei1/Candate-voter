import { KY_BALLOT_SOURCES, kyBallot, kentuckyPollsClosed, profileFor, stanceIssues, stancesFor } from "@/lib/site/ky";
import { type RateLimiter, DAILY_LIMIT_MESSAGE } from "@/lib/limits/dynamo-limit";
import { type ConverseFn } from "@/lib/chat/browser";
export const REFUSALS = { notEnough: "Too few sourced positions to compare.", topic: "The records don’t support a comparison on this issue.", differ: "No clear difference found.", agree: "No agreement found." } as const;
export type Evidence = { id: string; personId: string; personName: string; kind: "statement" | "vote"; issue: string | null; text: string; sourceName: string; sourceUrl: string; sourceDate: string | null; };
export type Claim = { text: string; cites: string[] }; type ComparePerson = { id: string; name: string; party: string; holdsOffice: boolean; writeIn: boolean };
export type CompareBasis = { raceId: string; title: string; people: ComparePerson[]; evidence: Evidence[]; topic?: string; know: Claim[]; };
export const COMPARE_RACE_IDS = [ "2026-senate-KY", "2026-house-KY-01", "2026-house-KY-02", "2026-house-KY-03", "2026-house-KY-04", "2026-house-KY-05", "2026-house-KY-06", ] as const;
function compareTitle(raceId: string): string { if (raceId.includes("senate")) return "U.S. Senate"; return `U.S. House District ${Number(raceId.slice(-2))}`; }
function partyWord(party: string): string { if (/^(Republican|Democratic|Libertarian) Party$/i.test(party)) return party.replace(/\s+Party$/i, ""); return party; }

export function compareBasis(raceId: string): CompareBasis | null { const race = kyBallot(raceId); if (!race) return null; const issues = new Map(stanceIssues().map((issue) => [issue.id, issue.label])); const evidence: Evidence[] = [];
  const people: ComparePerson[] = race.people.map((person) => ({ id: person.id, name: person.name, party: person.party, holdsOffice: person.holdsOffice, writeIn: person.role === "write-in" })); for (const person of race.people) {
    for (const stance of stancesFor(person.id)) {
      evidence.push({ id: `E${evidence.length + 1}`, personId: person.id, personName: person.name, kind: "statement", issue: issues.get(stance.issueId) ?? null, text: stance.text, sourceName: stance.sourceName, sourceUrl: stance.sourceUrl,
        sourceDate: stance.sourceDate }); } for (const vote of profileFor(person.id).votes) {
      evidence.push({ id: `E${evidence.length + 1}`, personId: person.id, personName: person.name, kind: "vote", issue: null, text: `Voted ${vote.vote} on ${vote.bill} (${vote.title}).`, sourceName: vote.sourceName, sourceUrl: vote.sourceUrl,
        sourceDate: vote.date }); } } const ballot = KY_BALLOT_SOURCES[0]; const clerk = KY_BALLOT_SOURCES[1]; const ballotId = `B1`; const clerkId = `B2`;
  evidence.push({ id: ballotId, personId: "", personName: "", kind: "statement", issue: null, text: ballot.note, sourceName: ballot.name, sourceUrl: ballot.url, sourceDate: "2026-11-03" },
    { id: clerkId, personId: "", personName: "", kind: "statement", issue: null, text: clerk.note, sourceName: clerk.name, sourceUrl: clerk.url, sourceDate: "2026-10-08" });
  const names = people.map((person) => `${person.name} (${person.writeIn ? "write-in" : partyWord(person.party)})`); const holder = people.find((person) => person.holdsOffice);
  const know: Claim[] = [ { text: `${people.length} candidates were on the November 3, 2026 ballot: ${names.join(", ")}.`, cites: [ballotId] },
    ...(holder ? [{ text: `${holder.name} held this seat and was running again.`, cites: [clerkId] }] : []), ]; if (race.note) know.push({ text: pastBallotNote(race.note), cites: [ballotId] });
  return { raceId, title: compareTitle(raceId), people, evidence, know: know.filter((claim) => claim.cites.length > 0) }; }

export function selectCandidates(basis: CompareBasis, personIds?: readonly string[]): CompareBasis { if (!personIds?.length) return basis; const selected = new Set(personIds); const people = basis.people.filter((person) => selected.has(person.id));
  if (people.length === basis.people.length) return basis; return { ...basis, people, evidence: basis.evidence.filter((row) => !row.personId || selected.has(row.personId)) }; }
export function normalizeTopic(text: string): string { return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^the /, "").replace(/\bhealthcare\b/g, "health care").replace(/\bdata centers?\b/g, "data centers"); }

export function comparisonOnTopic(basis: CompareBasis, topic: string): CompareBasis { const phrase = ` ${topic} `;
  return { ...basis, topic, evidence: basis.evidence.filter((row) => !row.personId || ` ${normalizeTopic(row.issue ?? "")} `.includes(phrase) || ` ${normalizeTopic(row.text)} `.includes(phrase)) }; }
type CompareOption = { raceId: string; title: string; know: Claim[]; ballot: Evidence[]; };
export function compareOption(basis: CompareBasis): CompareOption { return { raceId: basis.raceId, title: basis.title, know: basis.know, ballot: basis.evidence.filter((row) => !row.personId) }; }
function candidateEvidence(basis: CompareBasis): Evidence[] { return basis.evidence.filter((row) => row.personId); }
function pastBallotNote(note: string, now = new Date()): string { if (!kentuckyPollsClosed(now)) return note; return note.replace(/\bis not a candidate\b/g, "was not a candidate").replace(/\bis running\b/g, "was running"); }
export function candidatesWithEvidence(basis: CompareBasis): number { return new Set(basis.evidence.filter((row) => row.personId).map((row) => row.personId)).size; }

export function singleFlight<T>(pending: Map<string, Promise<T>>, key: string, work: () => Promise<T>): Promise<T> { const existing = pending.get(key); if (existing) return existing; const call = work().finally(() => pending.delete(key));
  pending.set(key, call); return call; }
export type CompareSummary = { raceId: string; mode: "ai" | "records"; know: Claim[]; differ: Claim[]; agree: Claim[]; differRefusal: string | null; agreeRefusal: string | null; notice: string | null; evidence: Evidence[]; };
const COMPARE_SYSTEM_PROMPT = `You compare candidates in one Kentucky race for voters who are short on time and new to politics.
Use ONLY the numbered records you are given. Do not use outside knowledge. Do not guess.
If the user message specifies a topic, limit the comparison to that topic.
Write plain, neutral sentences of 40 words or fewer. Name the candidates. Never say who is better, who to vote for, or who will win. No ratings or predictions.
"differ": points where two or more candidates took different positions or votes on the same topic.
"agree": points where two or more candidates took the same position or vote, or explicitly pursued the same policy goal. When their proposals differ, name only the shared goal. Mentioning the same topic is not agreement.
Compare candidates wherever the records support a point. A point need not cover everyone in the race.
Give up to three points per list, starting with the clearest.
Every claim must cite the record ids it relies on, and the cited records must come from at least two different candidates.
If the records do not support a point, leave that list empty. An empty list is a correct answer.
Reply with JSON only, no prose: {"differ":[{"text":"...","cites":["E1","E4"]}],"agree":[{"text":"...","cites":["E2","E5"]}]}`;
const MAX_CLAIMS = 4; const MAX_TEXT = 320; const MAX_OUTPUT_TOKENS = 1_800;

const BANNED: readonly RegExp[] = [ /\b(vote for|should vote|should (?:pick|choose|support)|we recommend|recommended)\b/i,
  /\b(will win|likely to win|expected to win|going to win|favou?red|favou?rite to|toss-?up|lean[s]? (republican|democrat)|flip(s|ped)?|front-?runner|underdog|ahead in the polls)\b/i,
  /\b(best|worst|strongest|weakest|better|worse|stronger|weaker|top|ideal|clear|right|wrong|smart|safe|obvious|superior|inferior)\s+(candidate|choice|pick|option|person|nominee)s?\b/i,
  /\b(is|are|was|were) the (best|worst|strongest|weakest|better|worse|stronger|weaker|superior|inferior)\b/i, /\b(rated|rating|ratings|ranked|ranking|grade[sd]?|scores? (higher|lower|better|worse))\b/i, ];
const banned = (text: string): boolean => BANNED.some((pattern) => pattern.test(text));

function compareUserMessage(basis: CompareBasis): string { const lines = basis.evidence.filter((row) => row.personId).map((row) => `${row.id} | ${row.personName} | ${row.kind}${row.issue ? ` | ${row.issue}` : ""} | ${row.text}`);
  const topic = basis.topic ? `\nTopic: ${basis.topic}.` : ""; return `Race: ${basis.title}, Kentucky, November 3, 2026.\nCandidates: ${basis.people.map((person) => person.name).join("; ")}.${topic}\nRecords:\n${lines.join("\n")}`; }

export function validateClaims(raw: unknown, basis: CompareBasis): Claim[] { if (!Array.isArray(raw)) return []; const owner = new Map(basis.evidence.filter((row) => row.personId).map((row) => [row.id, row.personId])); const out: Claim[] = [];
  for (const item of raw) { if (!item || typeof item !== "object") continue; const text = typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text.trim() : "";
    const cites = Array.isArray((item as { cites?: unknown }).cites) ? [...new Set(((item as { cites: unknown[] }).cites).filter((id): id is string => typeof id === "string" && owner.has(id)))] : [];
    if (!text || text.length > MAX_TEXT || banned(text) || /https?:\/\/|\]\(/i.test(text)) continue; const people = new Set(cites.map((id) => owner.get(id))); if (cites.length === 0 || people.size < 2) continue; out.push({ text, cites });
    if (out.length >= MAX_CLAIMS) break; } return out; }

export function parseModelJson(text: string): { differ?: unknown; agree?: unknown } | null { const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, ""); const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}"); if (start < 0 || end <= start) return null;
  try { const parsed: unknown = JSON.parse(trimmed.slice(start, end + 1)); return parsed && typeof parsed === "object" ? (parsed as { differ?: unknown; agree?: unknown }) : null; } catch { return null; } }

export function recordsOnlySummary(basis: CompareBasis, notice: string | null): CompareSummary { const enough = candidatesWithEvidence(basis) >= 2;
  return { raceId: basis.raceId, mode: "records", know: basis.know, differ: [], agree: [], differRefusal: enough ? null : REFUSALS.notEnough, agreeRefusal: enough ? null : REFUSALS.notEnough, notice, evidence: candidateEvidence(basis) }; }

export async function summarizeRace(basis: CompareBasis, deps: { converse: ConverseFn | null; modelId: string; signal?: AbortSignal }): Promise<CompareSummary> { if (candidatesWithEvidence(basis) < 2) return recordsOnlySummary(basis, null);
  if (!deps.converse) return recordsOnlySummary(basis, null); try {
    const response = await deps.converse({ modelId: deps.modelId, system: COMPARE_SYSTEM_PROMPT, messages: [{ role: "user", content: [{ text: compareUserMessage(basis) }] }], maxTokens: MAX_OUTPUT_TOKENS, signal: deps.signal, noTools: true });
    if (response.stopReason !== "end_turn") { console.warn("compare summary ended early:", basis.raceId, response.stopReason); return recordsOnlySummary(basis, null); }
    const text = response.message.content.map((block) => ("text" in block ? block.text : "")).join(""); const parsed = parseModelJson(text);
    if (!parsed) { console.warn("compare summary returned invalid JSON:", basis.raceId); return recordsOnlySummary(basis, null); } const differ = validateClaims(parsed.differ, basis); const agree = validateClaims(parsed.agree, basis);
    return { raceId: basis.raceId, mode: "ai", know: basis.know, differ, agree, differRefusal: differ.length > 0 ? null : REFUSALS.differ, agreeRefusal: agree.length > 0 ? null : REFUSALS.agree, notice: null, evidence: candidateEvidence(basis), };
  } catch (error) { console.error("compare summary failed:", error instanceof Error ? error.name : "Error"); return recordsOnlySummary(basis, null); } }
export const AI_CACHE_MS = 60 * 60 * 1000; export const FALLBACK_CACHE_MS = 5 * 60 * 1000; export const MODEL_CALLS_PER_MINUTE = 20; const BUDGET_MS = 15_000;
type CompareResult = { status: number; body: CompareSummary & { error?: "rate_limited"; message?: string }; headers?: Record<string, string> };
export type CompareService = { handle(raceId: string, clientKey: string, personIds?: readonly string[], topic?: string): Promise<CompareResult | null>; };

export function createCompareService(deps: { summarize: (basis: CompareBasis, budgetMs: number) => Promise<CompareSummary>; limiter: RateLimiter; globalLimiter: RateLimiter; dailyLimiter?: RateLimiter;
  usesModel?: (basis: CompareBasis) => boolean; now?: () => number; }): CompareService { const now = deps.now ?? Date.now; const cache = new Map<string, { until: number; body: CompareSummary }>();
  const pending = new Map<string, Promise<CompareResult>>(); async function compare(basis: CompareBasis, clientKey: string, deadline: number): Promise<CompareResult> {
    const key = JSON.stringify([basis.raceId, basis.people.map((person) => person.id), basis.topic]); const hit = cache.get(key); if (hit && now() < hit.until) return { status: 200, body: hit.body }; const inFlight = pending.get(key);
    if (inFlight) return inFlight; const perIp = await deps.limiter.take(`compare:${clientKey}`, now()); if (!perIp.ok) return tooManyRequests(basis, perIp.retryAfterSeconds); const filled = cache.get(key);
    if (filled && now() < filled.until) return { status: 200, body: filled.body }; return singleFlight(pending, key, async (): Promise<CompareResult> => { const global = await deps.globalLimiter.take("compare:all", now());
      if (!global.ok) return tooManyRequests(basis, global.retryAfterSeconds); if (deps.dailyLimiter && deps.usesModel?.(basis)) { const decision = await deps.dailyLimiter.take("daily", now()); if (!decision.ok) {
          return { status: 429, body: { ...recordsOnlySummary(basis, DAILY_LIMIT_MESSAGE), error: "rate_limited", message: DAILY_LIMIT_MESSAGE }, headers: { "retry-after": String(decision.retryAfterSeconds) } }; } }
      const remaining = deadline - now(); if (remaining <= 0) return { status: 200, body: recordsOnlySummary(basis, null) }; const summary = await deps.summarize(basis, remaining);
      cache.set(key, { until: now() + (summary.mode === "ai" ? AI_CACHE_MS : FALLBACK_CACHE_MS), body: summary }); return { status: 200, body: summary }; }); } return { async handle(raceId, clientKey, personIds, topic) {
      const deadline = now() + BUDGET_MS; const full = compareBasis(raceId); if (!full) return null; const basis = selectCandidates(full, personIds); if (!basis.people.length) return null; const normalized = topic && normalizeTopic(topic);
      if (!normalized) return compare(basis, clientKey, deadline); const focused = comparisonOnTopic(basis, normalized);
      if (candidatesWithEvidence(focused) >= 2) { const result = await compare(focused, clientKey, deadline); if (result.status !== 200 || result.body.mode === "records" || result.body.differ.length || result.body.agree.length) { return result; } }
      const general = await compare(basis, clientKey, deadline); return general.status === 200 ? { ...general, body: { ...general.body, notice: REFUSALS.topic } } : general; } }; }
function tooManyRequests(basis: CompareBasis, retryAfterSeconds: number): CompareResult { return { status: 429, body: recordsOnlySummary(basis, "Too many requests. Try again in a minute."), headers: { "retry-after": String(retryAfterSeconds) }, }; }
