import { AsyncLocalStorage } from "node:async_hooks";
import { documentClient } from "../aws/clients";
import { DynamoDBDocumentClient, GetCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { CORRECTION_PK_PREFIX, CORRECTIONS_GSI_PK, ENTITY_META_SK, FILING_SK_PREFIX, GSI1, INGEST_PK, INGEST_SK, TABLE_KEYS, TOTALS_INGEST_PK, candidatePk, entityKeys, correctionGsiSk, cycleGsiPk, racePk, candidateGsiSk, raceGsiSk, raceMatchesCycle, signalRace, appendExpectedRaces, type ExpectedRaceFilter, collapseIdenticalFilings, cleanCandidate, loadVisibleRace, presentCandidate, visibleRaces } from "./model";
import { text as nonEmpty } from "@/lib/core/index";
import { type Candidate, type FederalOffice, type Filing, type IngestWatermark, type Race } from "../types";
import { toDirectItem, toOutsideItem, type FinanceDirect, type FinanceOutside, type TotalsWatermark, fromDirectItem, fromOutsideItem, fromTotalsWatermark } from "../finance/fec";
import { memoizeRead } from "../cache/memo";
import { cache } from "react";
const SCHEMA_VERSION = 1; const OFFICES: readonly FederalOffice[] = ["president", "senate", "house"]; type Stored<T, Kind extends string, Sort extends string = string> = T & { pk: string; sk: Sort; entityType: Kind; schemaVersion: typeof SCHEMA_VERSION; };
type Indexed<T, Kind extends string> = Stored<T, Kind, typeof ENTITY_META_SK> & { gsi1pk: string; gsi1sk: string }; type RaceItem = Indexed<Race, "race">; type CandidateItem = Indexed<Candidate, "candidate">; type FilingItem = Stored<Filing, "filing">;
type WatermarkItem = Stored<IngestWatermark, "ingestWatermark", typeof INGEST_SK> & { pk: typeof INGEST_PK };
function isOffice(value: unknown): value is FederalOffice { return typeof value === "string" && OFFICES.includes(value as FederalOffice); }
function asString(value: unknown): string | null { return typeof value === "string" && value.length > 0 ? value : null; }
function strings<K extends string>(item: Record<string, unknown>, ...keys: K[]) { return Object.fromEntries(keys.map(key => [key, asString(item[key])])) as Record<K, string | null>; }
function asNumber(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : null; }
function asStatus(value: unknown): IngestWatermark["lastStatus"] { if (value === "running" || value === "success" || value === "error") { return value; } return "error"; }

export function toRaceItem(race: Race): RaceItem { if (race.cycle == null) { throw new Error(`Race ${race.raceId} is missing a cycle`); } const { hasCandidates, ...stored } = race; void hasCandidates;
  return { ...entityKeys.race(race.raceId), [GSI1.partition]: cycleGsiPk(race.cycle), [GSI1.sort]: raceGsiSk(race), entityType: "race", schemaVersion: SCHEMA_VERSION, ...stored, cycle: race.cycle }; }

export function toCandidateItem(candidate: Candidate): CandidateItem { const { partyLabel, ...stored } = candidate;
  return { ...entityKeys.candidate(candidate.candidateId), [GSI1.partition]: racePk(candidate.raceId), [GSI1.sort]: candidateGsiSk(candidate.candidateId), entityType: "candidate", schemaVersion: SCHEMA_VERSION, ...stored, ...(partyLabel ? { partyLabel } : {}) }; }
function toFilingItem(filing: Filing): FilingItem { return { ...entityKeys.filing(filing.candidateId, filing.filingId), entityType: "filing", schemaVersion: SCHEMA_VERSION, ...filing }; }

export function toWatermarkItem(watermark: IngestWatermark): WatermarkItem { const updatedAt = nonEmpty(watermark.updatedAt) ?? nonEmpty(watermark.lastRunAt); if (!updatedAt) { throw new Error("Ingest watermark is missing updatedAt"); }
  return { [TABLE_KEYS.partition]: INGEST_PK, [TABLE_KEYS.sort]: INGEST_SK, entityType: "ingestWatermark", schemaVersion: SCHEMA_VERSION, ...watermark, updatedAt }; }

export function fromRaceItem(item: Record<string, unknown>): Race | null { if (item.entityType !== "race" || !isOffice(item.office)) return null; const raceId = asString(item.raceId); const title = asString(item.title); const jurisdiction = asString(item.jurisdiction);
  if (!raceId || !title || !jurisdiction) return null; return { raceId, office: item.office, cycle: asNumber(item.cycle), ...strings(item, "state", "district"), title, jurisdiction, ...strings(item, "sourceUrl", "updatedAt"), ...(item.empty === true ? { empty: true as const } : {}) }; }

export function fromCandidateItem(item: Record<string, unknown>): Candidate | null { if (item.entityType !== "candidate" || !isOffice(item.office)) return null; if (typeof item.supersededBy === "string" && item.supersededBy.trim().length > 0) { return null; } const candidateId = asString(item.candidateId);
  const raceId = asString(item.raceId); const displayName = asString(item.displayName); if (!candidateId || !raceId || !displayName) return null;
  return { candidateId, raceId, displayName, nameAsFiled: asString(item.nameAsFiled), office: item.office, ...strings(item, "partyAffiliation", "partyLabel", "fecCandidateId", "sourceUrl", "sourceLoadedAt", "updatedAt") }; }

function fromFilingItem(item: Record<string, unknown>): Filing | null { if (item.entityType !== "filing" || item.formType !== "F2") return null; const filingId = asString(item.filingId); const candidateId = asString(item.candidateId); const raceId = asString(item.raceId);
  if (!filingId || !candidateId || !raceId) return null; return { filingId, candidateId, raceId, formType: "F2", ...strings(item, "fecFilingId", "imageNumber", "filedAt", "fecLoadTimestamp", "sourceUrl", "retrievedAt", "updatedAt") }; }

function fromWatermarkItem(item: Record<string, unknown>): IngestWatermark | null { if (item.entityType !== "ingestWatermark") return null;
  return { source: "fec-efile-form2", ...strings(item, "lastLoadTimestamp", "lastRunAt"), lastStatus: asStatus(item.lastStatus), lastError: asString(item.lastError), pagesFetched: asNumber(item.pagesFetched) ?? 0, filingsUpserted: asNumber(item.filingsUpserted) ?? 0,
    skipped: asNumber(item.skipped) ?? 0, updatedAt: asString(item.updatedAt) ?? asString(item.lastRunAt) ?? "" }; }

export function buildSetExpression(attributes: Record<string, unknown>): { UpdateExpression: string; ExpressionAttributeNames: Record<string, string>; ExpressionAttributeValues: Record<string, unknown>; } { const names: Record<string, string> = { "#createdAt": "createdAt" };
  const values: Record<string, unknown> = {}; const sets: string[] = [];
  for (const [key, value] of Object.entries(attributes)) { if (key === "createdAt") { throw new Error("createdAt is managed by the update expression"); } const nameKey = `#${key}`; const valueKey = `:${key}`; names[nameKey] = key; values[valueKey] = value; sets.push(`${nameKey} = ${valueKey}`); }
  if (typeof values[":updatedAt"] !== "string" || values[":updatedAt"].length === 0) { throw new Error("updatedAt is required on every upsert"); } sets.push("#createdAt = if_not_exists(#createdAt, :updatedAt)");
  return { UpdateExpression: `SET ${sets.join(", ")}`, ExpressionAttributeNames: names, ExpressionAttributeValues: values }; }
const TTL_MS = 60_000; const MAX_KEYS = 200; type Entry = { at: number; value: unknown }; const store = new Map<string, Entry>();
export function rosterCacheKey(kind: "race" | "candidates" | "watermark", id = ""): string { return id ? `${kind}:${id}` : kind; }
function primeRosterRead(key: string, value: unknown): void { store.set(key, { at: Date.now(), value: structuredClone(value) }); if (store.size <= MAX_KEYS) return; const oldest = store.keys().next().value; if (oldest) store.delete(oldest); }
function dropRosterRead(key: string): void { store.delete(key); }
export async function rosterRead<T>(key: string, load: () => Promise<T>): Promise<T> { const hit = store.get(key); if (hit && Date.now() - hit.at < TTL_MS) return structuredClone(hit.value) as T; const value = await load(); primeRosterRead(key, value); return structuredClone(value) as T; }
type CandidateUpsertResult = "applied" | "kept-newer"; export type VoterRepository = Omit<DynamoVoterRepository, "liveReads">; type CorrectionStatus = "new" | "reviewing" | "fixed" | "rejected"; type CorrectionEvent = { at: string; by: string; status: CorrectionStatus; };
export type StoredCorrection = { correctionId: string; raceId: string | null; candidateId: string | null; note: string; createdAt: string; status: CorrectionStatus; statusLog: CorrectionEvent[]; };
export function parseCorrectionStatus(value: unknown): CorrectionStatus { if (value === "new" || value === "reviewing" || value === "fixed" || value === "rejected") return value; return "new"; }
const CANDIDATE_MONOTONIC = "attribute_not_exists(#sourceLoadedAt) OR #sourceLoadedAt <= :sourceLoadedAt"; type DocumentClient = DynamoDBDocumentClient;
let cached: { client: DocumentClient; tableName: string } | null = null;
const readAbort = new AsyncLocalStorage<AbortSignal>();
export function runWithReadAbort<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> { return readAbort.run(signal, work); }
export function warmTableReads(): void { if (process.env.NEXT_PHASE === "phase-production-build") return; if (!process.env.AWS_LAMBDA_FUNCTION_NAME && !process.env.AWS_EXECUTION_ENV) return; try { void createDynamoRepository().getWatermark().catch(() => {}); } catch { } }
export const DEFAULT_TABLE_NAME = "candate-voter";
export function tableNameFromEnv(env: Record<string, string | undefined> = process.env): string { const name = env.CANDATE_TABLE_NAME?.trim(); return name || DEFAULT_TABLE_NAME; }
export function createDynamoRepository(options: { tableName?: string; client?: DocumentClient } = {}): VoterRepository { const tableName = options.tableName ?? tableNameFromEnv(); const client = options.client ?? getSharedClient(); return new DynamoVoterRepository(client, tableName); }
function getSharedClient(): DocumentClient { const tableName = tableNameFromEnv(); if (cached && cached.tableName === tableName) return cached.client; const client = documentClient(5); cached = { client, tableName }; return client; }

class DynamoVoterRepository { readonly liveReads = true; constructor(private readonly client: DocumentClient, private readonly tableName: string) {} async upsertRace(race: Race): Promise<void> { dropRosterRead(rosterCacheKey("race", race.raceId)); await this.update(toRaceItem(race)); }
  async upsertCandidate(candidate: Candidate): Promise<CandidateUpsertResult> { dropRosterRead(rosterCacheKey("candidates", candidate.raceId)); try { await this.update(toCandidateItem(candidate), CANDIDATE_MONOTONIC); return "applied"; } catch (error) {
      if (isConditionFailure(error)) return "kept-newer"; throw error; } } async upsertFiling(filing: Filing): Promise<void> { await this.update(toFilingItem(filing)); }
  async getRace(raceId: string): Promise<Race | null> { const race = await this.get(entityKeys.race(raceId), fromRaceItem); primeRosterRead(rosterCacheKey("race", raceId), race); return race; }
  async listRacesByCycle(cycle: number): Promise<Race[]> { const items = await this.queryIndex(cycleGsiPk(cycle)); return decodeRows(items, fromRaceItem).filter(race => raceMatchesCycle(race, cycle)); }
  async getCandidate(candidateId: string): Promise<Candidate | null> { return await this.get(entityKeys.candidate(candidateId), fromCandidateItem); }
  async listCandidatesForRace(raceId: string): Promise<Candidate[]> { const items = await this.queryIndex(racePk(raceId)); const candidates = decodeRows(items, fromCandidateItem); primeRosterRead(rosterCacheKey("candidates", raceId), candidates); return candidates; }
  async listFilingsForCandidate(candidateId: string): Promise<Filing[]> {
    const items = await this.queryAll({ KeyConditionExpression: "#pk = :pk AND begins_with(#sk, :prefix)", ExpressionAttributeNames: { "#pk": TABLE_KEYS.partition, "#sk": TABLE_KEYS.sort }, ExpressionAttributeValues: { ":pk": candidatePk(candidateId), ":prefix": FILING_SK_PREFIX } });
    return decodeRows(items, fromFilingItem); } async getWatermark(): Promise<IngestWatermark | null> { const watermark = await this.get({ pk: INGEST_PK, sk: INGEST_SK }, fromWatermarkItem, true); primeRosterRead(rosterCacheKey("watermark"), watermark); return watermark; }
  async saveWatermark(watermark: IngestWatermark): Promise<void> { dropRosterRead(rosterCacheKey("watermark")); await this.update(toWatermarkItem(watermark)); } async saveCorrection(correction: StoredCorrection): Promise<void> {
    await this.update({ pk: `${CORRECTION_PK_PREFIX}${correction.correctionId}`, sk: ENTITY_META_SK, entityType: "correction", correctionId: correction.correctionId, ...(correction.raceId ? { raceId: correction.raceId } : {}),
      ...(correction.candidateId ? { candidateId: correction.candidateId } : {}), note: correction.note, ...correctionFields(correction), [GSI1.partition]: CORRECTIONS_GSI_PK, [GSI1.sort]: correctionGsiSk(correction.createdAt, correction.correctionId), updatedAt: correction.createdAt }); }
  async listCorrections(limit = 50): Promise<StoredCorrection[]> { const cap = correctionLimit(limit); const signal = readAbort.getStore(); throwIfAborted(signal);
    const result = await this.client.send(new QueryCommand({ TableName: this.tableName, IndexName: GSI1.name, KeyConditionExpression: "#pk = :pk", ExpressionAttributeNames: { "#pk": GSI1.partition }, ExpressionAttributeValues: { ":pk": CORRECTIONS_GSI_PK }, ScanIndexForward: false,
        Limit: cap }), signal ? { abortSignal: signal } : {}); return (result.Items ?? []).flatMap((item) => { const record = asRecord(item); const correction = record ? correctionFromItem(record) : null; return correction ? [correction] : []; }); }
  async updateCorrectionStatus(correctionId: string, status: CorrectionStatus, actor: string, at: string): Promise<StoredCorrection | null> { const current = await this.get({ pk: `${CORRECTION_PK_PREFIX}${correctionId}`, sk: ENTITY_META_SK }, correctionFromItem, true); if (!current) return null;
    const statusLog = correctionHistory(current, { at, by: actor, status }); await this.update({ pk: `${CORRECTION_PK_PREFIX}${correctionId}`, sk: ENTITY_META_SK, status, statusLog, updatedAt: at }); return { ...current, status, statusLog }; }
  async upsertFinanceDirect(row: FinanceDirect): Promise<void> { await this.update(toDirectItem(row)); } async upsertFinanceOutside(row: FinanceOutside): Promise<void> { await this.update(toOutsideItem(row)); }
  async listFinance(cycle: number): Promise<{ direct: FinanceDirect[]; outside: FinanceOutside[] }> { const items = await this.queryIndex(`FINANCE#${cycle}`); return { direct: decodeRows(items, fromDirectItem), outside: decodeRows(items, fromOutsideItem) }; }
  async getTotalsWatermark(): Promise<TotalsWatermark | null> { return await this.get({ pk: TOTALS_INGEST_PK, sk: INGEST_SK }, fromTotalsWatermark, true); } async saveTotalsWatermark(watermark: TotalsWatermark): Promise<void> {
    await this.update({ pk: TOTALS_INGEST_PK, sk: INGEST_SK, entityType: "totalsWatermark", source: watermark.source, lastRunAt: watermark.lastRunAt, lastStatus: watermark.lastStatus, lastError: watermark.lastError, httpStatus: watermark.httpStatus, retryAfterMs: watermark.retryAfterMs,
      candidatesSeen: watermark.candidatesSeen, directUpserted: watermark.directUpserted, periodsUpserted: watermark.periodsUpserted, outsideUpserted: watermark.outsideUpserted, cursorCycle: watermark.cursorCycle, cursorCandidateId: watermark.cursorCandidateId, updatedAt: watermark.updatedAt, }); }
  async markCandidateSuperseded(candidateId: string, supersededBy: string): Promise<void> {
    await this.client.send(new UpdateCommand({ TableName: this.tableName, Key: entityKeys.candidate(candidateId), UpdateExpression: "SET #supersededBy = :supersededBy", ExpressionAttributeNames: { "#supersededBy": "supersededBy", "#pk": "pk" },
        ExpressionAttributeValues: { ":supersededBy": supersededBy }, ConditionExpression: "attribute_exists(#pk)" })); } private async update(item: Record<string, unknown>, conditionExpression?: string): Promise<void> { const { pk, sk, ...attributes } = item;
    if (typeof pk !== "string" || typeof sk !== "string") { throw new Error("Item is missing pk or sk"); } const expression = buildSetExpression(attributes);
    await this.client.send(new UpdateCommand({ TableName: this.tableName, Key: { pk, sk }, ...expression, ...(conditionExpression ? { ConditionExpression: conditionExpression } : {}) })); }
  private async get<T>(key: { pk: string; sk: string }, decode: (row: Record<string, unknown>) => T | null, consistent = false): Promise<T | null> { const signal = readAbort.getStore(); throwIfAborted(signal);
    const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: key, ConsistentRead: consistent }), signal ? { abortSignal: signal } : {}); const item = asRecord(result.Item); return item ? decode(item) : null; }
  private queryIndex(partition: string) { return this.queryAll({ IndexName: GSI1.name, KeyConditionExpression: "#gsi1pk = :gsi1pk", ExpressionAttributeNames: { "#gsi1pk": GSI1.partition }, ExpressionAttributeValues: { ":gsi1pk": partition } }); }
  private async queryAll(input: { IndexName?: string; KeyConditionExpression: string; ExpressionAttributeNames: Record<string, string>; ExpressionAttributeValues: Record<string, unknown>; }): Promise<Record<string, unknown>[]> { const items: Record<string, unknown>[] = [];
    let startKey: Record<string, unknown> | undefined; const signal = readAbort.getStore(); do { throwIfAborted(signal); const result = await this.client.send(new QueryCommand({ TableName: this.tableName, ...input, ExclusiveStartKey: startKey }), signal ? { abortSignal: signal } : {});
      for (const item of result.Items ?? []) { const record = asRecord(item); if (record) items.push(record); } startKey = result.LastEvaluatedKey; } while (startKey); return items; } }
function decodeRows<T>(items: Record<string, unknown>[], decode: (item: Record<string, unknown>) => T | null): T[] { return items.map(decode).filter((row): row is T => row !== null); }
export function isLiveRepository(repo: object): boolean { return "liveReads" in repo && (repo as { liveReads?: boolean }).liveReads === true; }
function throwIfAborted(signal: AbortSignal | undefined): void { if (!signal?.aborted) return; const error = new Error("The operation was aborted"); error.name = "AbortError"; throw error; }

function correctionFromItem(item: Record<string, unknown>): StoredCorrection | null { if (typeof item.correctionId !== "string" || typeof item.note !== "string") return null; const createdAt = typeof item.createdAt === "string" ? item.createdAt : typeof item.updatedAt === "string" ? item.updatedAt : null;
  if (!createdAt) return null; return { correctionId: item.correctionId, raceId: typeof item.raceId === "string" ? item.raceId : null, candidateId: typeof item.candidateId === "string" ? item.candidateId : null, note: item.note, createdAt, status: parseCorrectionStatus(item.status),
    statusLog: readStatusLog(item.statusLog, createdAt) }; }

function readStatusLog(value: unknown, createdAt: string): CorrectionEvent[] { if (!Array.isArray(value)) return [{ at: createdAt, by: "public", status: "new" }];
  const events = value.flatMap((entry) => { if (!entry || typeof entry !== "object") return []; const record = entry as Record<string, unknown>; if (typeof record.at !== "string") return [];
    return [{ at: record.at, by: typeof record.by === "string" ? record.by : "public", status: parseCorrectionStatus(record.status) }]; }); return events.length > 0 ? events : [{ at: createdAt, by: "public", status: "new" }]; }
function asRecord(value: unknown): Record<string, unknown> | null { if (!value || typeof value !== "object" || Array.isArray(value)) return null; return value as Record<string, unknown>; }
function isConditionFailure(error: unknown): boolean { return (typeof error === "object" && error !== null && "name" in error && error.name === "ConditionalCheckFailedException"); }
function correctionFields(row: StoredCorrection) { const initial: CorrectionEvent = { at: row.createdAt, by: "public", status: "new" }; return { status: row.status ?? "new", statusLog: row.statusLog?.length ? row.statusLog : [initial] }; }
function correctionLimit(limit: number) { return Math.min(Math.max(Math.floor(limit), 1), 100); }
function correctionHistory(row: StoredCorrection, event: CorrectionEvent) { return [...row.statusLog, event].slice(-20); }
function select<T>(rows: Map<string, T>, include: (row: T) => boolean, order: (a: T, b: T) => number) { return [...rows.values()].filter(include).sort(order).map(row => clone(row)); }

export class MemoryVoterRepository implements VoterRepository { private readonly races = new Map<string, Race>(); private readonly candidates = new Map<string, Candidate>(); private readonly filings = new Map<string, Filing>(); private readonly superseded = new Set<string>();
  private watermark: IngestWatermark | null = null; readonly corrections: StoredCorrection[] = []; private readonly financeDirect: FinanceDirect[] = []; private readonly financeOutside: FinanceOutside[] = []; private totalsWatermark: TotalsWatermark | null = null;
  async upsertRace(race: Race): Promise<void> { this.races.set(entityKeys.race(race.raceId).pk, clone(race)); } async upsertCandidate(candidate: Candidate): Promise<CandidateUpsertResult> { const existing = this.candidates.get(entityKeys.candidate(candidate.candidateId).pk);
    if (existing?.sourceLoadedAt && candidate.sourceLoadedAt && existing.sourceLoadedAt > candidate.sourceLoadedAt) { return "kept-newer"; } this.candidates.set(entityKeys.candidate(candidate.candidateId).pk, clone(candidate)); return "applied"; }
  async upsertFiling(filing: Filing): Promise<void> { this.filings.set(`${filing.candidateId}#${filing.filingId}`, clone(filing)); } async getRace(raceId: string): Promise<Race | null> { return clone(this.races.get(entityKeys.race(raceId).pk) ?? null); }
  async listRacesByCycle(cycle: number): Promise<Race[]> { return select(this.races, (race) => raceMatchesCycle(race, cycle), (a, b) => a.raceId.localeCompare(b.raceId)); }
  async getCandidate(candidateId: string): Promise<Candidate | null> { if (this.superseded.has(candidateId)) return null; return clone(this.candidates.get(entityKeys.candidate(candidateId).pk) ?? null); }
  async listCandidatesForRace(raceId: string): Promise<Candidate[]> { return select(this.candidates, (candidate) => candidate.raceId === raceId && !this.superseded.has(candidate.candidateId), (a, b) => a.displayName.localeCompare(b.displayName)); }
  async listFilingsForCandidate(candidateId: string): Promise<Filing[]> { return select(this.filings, (filing) => filing.candidateId === candidateId, (a, b) => { const left = a.fecLoadTimestamp ?? ""; const right = b.fecLoadTimestamp ?? ""; if (left !== right) return left.localeCompare(right);
        return a.filingId.localeCompare(b.filingId); }); } async getWatermark(): Promise<IngestWatermark | null> { return clone(this.watermark); } async saveWatermark(watermark: IngestWatermark): Promise<void> { this.watermark = clone(watermark); }
  async saveCorrection(correction: StoredCorrection): Promise<void> { this.corrections.push(clone({ ...correction, ...correctionFields(correction) })); }
  async updateCorrectionStatus(correctionId: string, status: CorrectionStatus, actor: string, at: string): Promise<StoredCorrection | null> { const current = this.corrections.find((item) => item.correctionId === correctionId); if (!current) return null; current.status = status;
    current.statusLog = correctionHistory(current, { at, by: actor, status }); return clone(current); } async upsertFinanceDirect(row: FinanceDirect): Promise<void> {
    const index = this.financeDirect.findIndex((item) => item.cycle === row.cycle && item.candidateId === row.candidateId && item.scope === row.scope && item.committeeId === row.committeeId && item.coverageEnd === row.coverageEnd && item.fileNumber === row.fileNumber);
    if (index >= 0) this.financeDirect[index] = clone(row); else this.financeDirect.push(clone(row)); } async upsertFinanceOutside(row: FinanceOutside): Promise<void> {
    const index = this.financeOutside.findIndex((item) => item.cycle === row.cycle && item.candidateId === row.candidateId && item.committeeId === row.committeeId && item.support === row.support); if (index >= 0) this.financeOutside[index] = clone(row); else this.financeOutside.push(clone(row)); }
  async listFinance(cycle: number): Promise<{ direct: FinanceDirect[]; outside: FinanceOutside[] }> { return { direct: this.financeDirect.filter((row) => row.cycle === cycle).map((row) => clone(row)), outside: this.financeOutside.filter((row) => row.cycle === cycle).map((row) => clone(row)), }; }
  async getTotalsWatermark(): Promise<TotalsWatermark | null> { return clone(this.totalsWatermark); } async saveTotalsWatermark(watermark: TotalsWatermark): Promise<void> { this.totalsWatermark = clone(watermark); }
  async listCorrections(limit = 50): Promise<StoredCorrection[]> { const cap = correctionLimit(limit); return [...this.corrections] .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.correctionId.localeCompare(a.correctionId)).slice(0, cap).map((item) => clone(item)); }
  async markCandidateSuperseded(candidateId: string, supersededBy: string): Promise<void> { if (!this.candidates.has(entityKeys.candidate(candidateId).pk)) return; if (!supersededBy.trim()) return; this.superseded.add(candidateId); } }
function clone<T>(value: T): T { return structuredClone(value); }
export function logReadError(operation: string, error: unknown): void { const name = error instanceof Error ? error.name : "Error"; const message = error instanceof Error ? error.message : "unknown error"; console.error(`DynamoDB ${operation} failed: ${name}: ${message}`); }
export const readRacePartition = memoizeRead((cycle: number) => createDynamoRepository().listRacesByCycle(cycle), (error) => logReadError("listRacesByCycle", error));

export async function listRacesForCycles(repo: Pick<VoterRepository, "listRacesByCycle">, cycles: readonly number[]): Promise<Array<{ cycle: number; races: Race[] }>> { const groups = await Promise.all(cycles.map(async (cycle) => ({ cycle, races: await loadCycleRaces(repo, cycle) })));
  return groups.filter((group) => group.races.length > 0); }
type RaceReader = Pick<VoterRepository, "listRacesByCycle">;
export async function loadStoredRaces(repo: RaceReader, cycles: readonly number[]) { const groups = await Promise.all(cycles.map(year => repo.listRacesByCycle(year))); return visibleRaces(groups.flat()); }
export function filterRaces(races: readonly Race[], { state, office }: ExpectedRaceFilter) { return races.filter(race => (!state || race.state === state) && (!office || race.office === office)); }
export async function loadPublicCandidate(repo: Pick<VoterRepository, "getCandidate">, id: string) { const candidate = await repo.getCandidate(id); return candidate ? presentCandidate(candidate) : null; }
export async function storedCycle(repo: RaceReader, cycle: number) { return (await loadStoredRaces(repo, [cycle])).filter(row => raceMatchesCycle(row, cycle)); }
export async function loadCycleRaces(repo: Pick<VoterRepository, "listRacesByCycle">, cycle: number): Promise<Race[]> { const stored = await storedCycle(repo, cycle); return appendExpectedRaces(stored, [cycle]).map(signalRace); }
export const readRace = cache((raceId: string) => loadVisibleRace(createDynamoRepository(), raceId));
async function loadCleanCandidate(repo: Pick<VoterRepository, "getCandidate">, candidateId: string) { const candidate = await repo.getCandidate(candidateId); return candidate ? cleanCandidate(candidate) : null; }
export const readCandidate = cache((candidateId: string) => loadCleanCandidate(createDynamoRepository(), candidateId)); export const readWatermark = cache(() => createDynamoRepository().getWatermark());
export async function loadCandidateFilings(repo: Pick<VoterRepository, "listFilingsForCandidate">, candidateId: string) { return collapseIdenticalFilings(await repo.listFilingsForCandidate(candidateId)); }
export async function loadRaceIndex(repo: Pick<VoterRepository, "listRacesByCycle">, cycles: readonly number[], filter: ExpectedRaceFilter) { const rows = await loadStoredRaces(repo, cycles); return filterRaces(appendExpectedRaces(rows, cycles, filter), filter); }
export function sortFilings(filings: readonly Filing[]): Filing[] { return [...filings].sort((a, b) => { const byLoad = (b.fecLoadTimestamp ?? "").localeCompare(a.fecLoadTimestamp ?? ""); if (byLoad !== 0) return byLoad; return b.filingId.localeCompare(a.filingId); }); }
