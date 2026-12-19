import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  CORRECTIONS_GSI_PK,
  CORRECTION_PK_PREFIX,
  ENTITY_META_SK,
  FILING_SK_PREFIX,
  GSI1,
  INGEST_PK,
  INGEST_SK,
  TABLE_KEYS,
  TOTALS_INGEST_PK,
  appendExpectedRaces,
  candidateGsiSk,
  candidatePk,
  cleanCandidate,
  collapseIdenticalFilings,
  correctionGsiSk,
  cycleGsiPk,
  entityKeys,
  loadVisibleRace,
  presentCandidate,
  raceGsiSk,
  raceMatchesCycle,
  racePk,
  signalRace,
  type Candidate,
  type ExpectedRaceFilter,
  type FederalOffice,
  type Filing,
  type IngestWatermark,
  type Race,
  visibleRaces
} from "./model";
import { text as nonEmpty, COPY_FIELDS, copyFromItem, emptySiteCopy, extensionForType, type MediaSlot, type SiteCopy } from "./site";
import {
  fromDirectItem,
  fromOutsideItem,
  fromTotalsWatermark,
  toDirectItem,
  toOutsideItem,
  type FinanceDirect,
  type FinanceOutside,
  type TotalsWatermark
} from "./finance";
import { cache } from "react";
import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export function documentClient(maxAttempts?: number) {
  const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";
  return DynamoDBDocumentClient.from(new DynamoDBClient({ region, maxAttempts }), { marshallOptions: { removeUndefinedValues: true } });
}
const FRESH_MS = 10 * 60_000;
const MAX_AGE_MS = 6 * 60 * 60_000;
const RETRY_MS = 60_000;
const MEMO_KEYS = 32;
type MemoEntry<T> = { good?: { value: T; at: number; }; pending?: Promise<T>; failure?: { error: unknown; retryAt: number; }; };

export function memoizeRead<K, T>(read: (key: K) => Promise<T>, logError: (error: unknown) => void, now = Date.now) {
  const entries = new Map<K, MemoEntry<T>>();
  return async (key: K): Promise<T> => {
    const entry = entries.get(key) ?? {};
    entries.delete(key);
    entries.set(key, entry);
    for (const [oldKey, oldEntry] of entries) {
      if (entries.size <= MEMO_KEYS) break;
      if (oldKey !== key && !oldEntry.pending) entries.delete(oldKey);
    }
    const time = now();
    const good = entry.good;
    const age = good ? time - good.at : Infinity;
    if (good && age < FRESH_MS) return good.value;
    if (!entry.pending && (!entry.failure || time >= entry.failure.retryAt)) {
      entry.pending = Promise.resolve().then(() => read(key)).then(value => {
        entry.good = { value, at: now() };
        entry.failure = undefined;
        return value;
      }).catch((error: unknown) => {
        if (!entry.failure) logError(error);
        entry.failure = { error, retryAt: now() + RETRY_MS };
        throw error;
      }).finally(() => {
        entry.pending = undefined;
      });
      void entry.pending.catch(() => {});
    }
    if (good && age < MAX_AGE_MS) return good.value;
    if (entry.pending) return entry.pending;
    throw entry.failure?.error;
  };
}
const SCHEMA_VERSION = 1;
const OFFICES: readonly FederalOffice[] = ["president", "senate", "house"];
type Stored<T, Kind extends string, Sort extends string = string> = T & {
  pk: string;
  sk: Sort;
  entityType: Kind;
  schemaVersion: typeof SCHEMA_VERSION;
};
type Indexed<T, Kind extends string> = Stored<T, Kind, typeof ENTITY_META_SK> & { gsi1pk: string; gsi1sk: string; };
type RaceItem = Indexed<Race, "race">;
type CandidateItem = Indexed<Candidate, "candidate">;
type FilingItem = Stored<Filing, "filing">;
type WatermarkItem = Stored<IngestWatermark, "ingestWatermark", typeof INGEST_SK> & { pk: typeof INGEST_PK; };

function isOffice(value: unknown): value is FederalOffice {
  return typeof value === "string" && OFFICES.includes(value as FederalOffice);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function strings<K extends string>(item: Record<string, unknown>, ...keys: K[]) {
  return Object.fromEntries(keys.map(key => [key, asString(item[key])])) as Record<K, string | null>;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asStatus(value: unknown): IngestWatermark["lastStatus"] {
  if (value === "running" || value === "success" || value === "error") {
    return value;
  }
  return "error";
}

export function toRaceItem(race: Race): RaceItem {
  if (race.cycle == null) {
    throw new Error(`Race ${race.raceId} is missing a cycle`);
  }
  const { hasCandidates, ...stored } = race;
  void hasCandidates;
  return {
    ...entityKeys.race(race.raceId),
    [GSI1.partition]: cycleGsiPk(race.cycle),
    [GSI1.sort]: raceGsiSk(race),
    entityType: "race",
    schemaVersion: SCHEMA_VERSION,
    ...stored,
    cycle: race.cycle
  };
}

export function toCandidateItem(candidate: Candidate): CandidateItem {
  const { partyLabel, ...stored } = candidate;
  return {
    ...entityKeys.candidate(candidate.candidateId),
    [GSI1.partition]: racePk(candidate.raceId),
    [GSI1.sort]: candidateGsiSk(candidate.candidateId),
    entityType: "candidate",
    schemaVersion: SCHEMA_VERSION,
    ...stored,
    ...(partyLabel ? { partyLabel } : {})
  };
}

function toFilingItem(filing: Filing): FilingItem {
  return { ...entityKeys.filing(filing.candidateId, filing.filingId), entityType: "filing", schemaVersion: SCHEMA_VERSION, ...filing };
}

export function toWatermarkItem(watermark: IngestWatermark): WatermarkItem {
  const updatedAt = nonEmpty(watermark.updatedAt) ?? nonEmpty(watermark.lastRunAt);
  if (!updatedAt) {
    throw new Error("Ingest watermark is missing updatedAt");
  }
  return {
    [TABLE_KEYS.partition]: INGEST_PK,
    [TABLE_KEYS.sort]: INGEST_SK,
    entityType: "ingestWatermark",
    schemaVersion: SCHEMA_VERSION,
    ...watermark,
    updatedAt
  };
}

export function fromRaceItem(item: Record<string, unknown>): Race | null {
  if (item.entityType !== "race" || !isOffice(item.office)) return null;
  const raceId = asString(item.raceId);
  const title = asString(item.title);
  const jurisdiction = asString(item.jurisdiction);
  if (!raceId || !title || !jurisdiction) return null;
  return {
    raceId,
    office: item.office,
    cycle: asNumber(item.cycle),
    ...strings(item, "state", "district"),
    title,
    jurisdiction,
    ...strings(item, "sourceUrl", "updatedAt"),
    ...(item.empty === true ? { empty: true as const } : {})
  };
}

export function fromCandidateItem(item: Record<string, unknown>): Candidate | null {
  if (item.entityType !== "candidate" || !isOffice(item.office)) return null;
  if (typeof item.supersededBy === "string" && item.supersededBy.trim().length > 0) {
    return null;
  }
  const candidateId = asString(item.candidateId);
  const raceId = asString(item.raceId);
  const displayName = asString(item.displayName);
  if (!candidateId || !raceId || !displayName) return null;
  return {
    candidateId,
    raceId,
    displayName,
    nameAsFiled: asString(item.nameAsFiled),
    office: item.office,
    ...strings(item, "partyAffiliation", "partyLabel", "fecCandidateId", "sourceUrl", "sourceLoadedAt", "updatedAt")
  };
}

function fromFilingItem(item: Record<string, unknown>): Filing | null {
  if (item.entityType !== "filing" || item.formType !== "F2") return null;
  const filingId = asString(item.filingId);
  const candidateId = asString(item.candidateId);
  const raceId = asString(item.raceId);
  if (!filingId || !candidateId || !raceId) return null;
  return {
    filingId,
    candidateId,
    raceId,
    formType: "F2",
    ...strings(item, "fecFilingId", "imageNumber", "filedAt", "fecLoadTimestamp", "sourceUrl", "retrievedAt", "updatedAt")
  };
}

function fromWatermarkItem(item: Record<string, unknown>): IngestWatermark | null {
  if (item.entityType !== "ingestWatermark") return null;
  return {
    source: "fec-efile-form2",
    ...strings(item, "lastLoadTimestamp", "lastRunAt"),
    lastStatus: asStatus(item.lastStatus),
    lastError: asString(item.lastError),
    pagesFetched: asNumber(item.pagesFetched) ?? 0,
    filingsUpserted: asNumber(item.filingsUpserted) ?? 0,
    skipped: asNumber(item.skipped) ?? 0,
    updatedAt: asString(item.updatedAt) ?? asString(item.lastRunAt) ?? ""
  };
}

export function buildSetExpression(attributes: Record<string, unknown>): {
  UpdateExpression: string;
  ExpressionAttributeNames: Record<string, string>;
  ExpressionAttributeValues: Record<string, unknown>;
} {
  const names: Record<string, string> = { "#createdAt": "createdAt" };
  const values: Record<string, unknown> = {};
  const sets: string[] = [];
  for (const [key, value] of Object.entries(attributes)) {
    if (key === "createdAt") {
      throw new Error("createdAt is managed by the update expression");
    }
    const nameKey = `#${key}`;
    const valueKey = `:${key}`;
    names[nameKey] = key;
    values[valueKey] = value;
    sets.push(`${nameKey} = ${valueKey}`);
  }
  if (typeof values[":updatedAt"] !== "string" || values[":updatedAt"].length === 0) {
    throw new Error("updatedAt is required on every upsert");
  }
  sets.push("#createdAt = if_not_exists(#createdAt, :updatedAt)");
  return {
    UpdateExpression: `SET ${sets.join(", ")}`,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values
  };
}
const TTL_MS = 60_000;
const MAX_KEYS = 200;
type Entry = { at: number; value: unknown; };
const store = new Map<string, Entry>();

export function rosterCacheKey(kind: "race" | "candidates" | "watermark", id = ""): string {
  return id ? `${kind}:${id}` : kind;
}

function primeRosterRead(key: string, value: unknown): void {
  store.set(key, { at: Date.now(), value: structuredClone(value) });
  if (store.size <= MAX_KEYS) return;
  const oldest = store.keys().next().value;
  if (oldest) store.delete(oldest);
}

function dropRosterRead(key: string): void {
  store.delete(key);
}

export async function rosterRead<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return structuredClone(hit.value) as T;
  const value = await load();
  primeRosterRead(key, value);
  return structuredClone(value) as T;
}
type CandidateUpsertResult = "applied" | "kept-newer";
export type VoterRepository = Omit<DynamoVoterRepository, "liveReads">;
type CorrectionStatus = "new" | "reviewing" | "fixed" | "rejected";
type CorrectionEvent = { at: string; by: string; status: CorrectionStatus; };
export type StoredCorrection = {
  correctionId: string;
  raceId: string | null;
  candidateId: string | null;
  note: string;
  createdAt: string;
  status: CorrectionStatus;
  statusLog: CorrectionEvent[];
};

export function parseCorrectionStatus(value: unknown): CorrectionStatus {
  if (value === "new" || value === "reviewing" || value === "fixed" || value === "rejected") return value;
  return "new";
}
const CANDIDATE_MONOTONIC = "attribute_not_exists(#sourceLoadedAt) OR #sourceLoadedAt <= :sourceLoadedAt";
type DocumentClient = DynamoDBDocumentClient;
let cached: { client: DocumentClient; tableName: string; } | null = null;
const readAbort = new AsyncLocalStorage<AbortSignal>();

export function runWithReadAbort<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  return readAbort.run(signal, work);
}

export function warmTableReads(): void {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.AWS_LAMBDA_FUNCTION_NAME && !process.env.AWS_EXECUTION_ENV) return;
  try {
    void createDynamoRepository().getWatermark().catch(() => {});
  } catch {}
}
export const DEFAULT_TABLE_NAME = "candate-voter";

export function tableNameFromEnv(env: Record<string, string | undefined> = process.env): string {
  const name = env.CANDATE_TABLE_NAME?.trim();
  return name || DEFAULT_TABLE_NAME;
}

export function createDynamoRepository(options: { tableName?: string; client?: DocumentClient; } = {}): VoterRepository {
  const tableName = options.tableName ?? tableNameFromEnv();
  const client = options.client ?? getSharedClient();
  return new DynamoVoterRepository(client, tableName);
}

function getSharedClient(): DocumentClient {
  const tableName = tableNameFromEnv();
  if (cached && cached.tableName === tableName) return cached.client;
  const client = documentClient(5);
  cached = { client, tableName };
  return client;
}
class DynamoVoterRepository {
  readonly liveReads = true;
  constructor(private readonly client: DocumentClient, private readonly tableName: string) {}
  async upsertRace(race: Race): Promise<void> {
    dropRosterRead(rosterCacheKey("race", race.raceId));
    await this.update(toRaceItem(race));
  }
  async upsertCandidate(candidate: Candidate): Promise<CandidateUpsertResult> {
    dropRosterRead(rosterCacheKey("candidates", candidate.raceId));
    try {
      await this.update(toCandidateItem(candidate), CANDIDATE_MONOTONIC);
      return "applied";
    } catch (error) {
      if (isConditionFailure(error)) return "kept-newer";
      throw error;
    }
  }
  async upsertFiling(filing: Filing): Promise<void> {
    await this.update(toFilingItem(filing));
  }
  async getRace(raceId: string): Promise<Race | null> {
    const race = await this.get(entityKeys.race(raceId), fromRaceItem);
    primeRosterRead(rosterCacheKey("race", raceId), race);
    return race;
  }
  async listRacesByCycle(cycle: number): Promise<Race[]> {
    const items = await this.queryIndex(cycleGsiPk(cycle));
    return decodeRows(items, fromRaceItem).filter(race => raceMatchesCycle(race, cycle));
  }
  async getCandidate(candidateId: string): Promise<Candidate | null> {
    return await this.get(entityKeys.candidate(candidateId), fromCandidateItem);
  }
  async listCandidatesForRace(raceId: string): Promise<Candidate[]> {
    const items = await this.queryIndex(racePk(raceId));
    const candidates = decodeRows(items, fromCandidateItem);
    primeRosterRead(rosterCacheKey("candidates", raceId), candidates);
    return candidates;
  }
  async listFilingsForCandidate(candidateId: string): Promise<Filing[]> {
    const items = await this.queryAll({
      KeyConditionExpression: "#pk = :pk AND begins_with(#sk, :prefix)",
      ExpressionAttributeNames: { "#pk": TABLE_KEYS.partition, "#sk": TABLE_KEYS.sort },
      ExpressionAttributeValues: { ":pk": candidatePk(candidateId), ":prefix": FILING_SK_PREFIX }
    });
    return decodeRows(items, fromFilingItem);
  }
  async getWatermark(): Promise<IngestWatermark | null> {
    const watermark = await this.get({ pk: INGEST_PK, sk: INGEST_SK }, fromWatermarkItem, true);
    primeRosterRead(rosterCacheKey("watermark"), watermark);
    return watermark;
  }
  async saveWatermark(watermark: IngestWatermark): Promise<void> {
    dropRosterRead(rosterCacheKey("watermark"));
    await this.update(toWatermarkItem(watermark));
  }
  async saveCorrection(correction: StoredCorrection): Promise<void> {
    await this.update({
      pk: `${CORRECTION_PK_PREFIX}${correction.correctionId}`,
      sk: ENTITY_META_SK,
      entityType: "correction",
      correctionId: correction.correctionId,
      ...(correction.raceId ? { raceId: correction.raceId } : {}),
      ...(correction.candidateId ? { candidateId: correction.candidateId } : {}),
      note: correction.note,
      ...correctionFields(correction),
      [GSI1.partition]: CORRECTIONS_GSI_PK,
      [GSI1.sort]: correctionGsiSk(correction.createdAt, correction.correctionId),
      updatedAt: correction.createdAt
    });
  }
  async listCorrections(limit = 50): Promise<StoredCorrection[]> {
    const cap = correctionLimit(limit);
    const signal = readAbort.getStore();
    throwIfAborted(signal);
    const result = await this.client.send(new QueryCommand({
      TableName: this.tableName,
      IndexName: GSI1.name,
      KeyConditionExpression: "#pk = :pk",
      ExpressionAttributeNames: { "#pk": GSI1.partition },
      ExpressionAttributeValues: { ":pk": CORRECTIONS_GSI_PK },
      ScanIndexForward: false,
      Limit: cap
    }), signal ? { abortSignal: signal } : {});
    return (result.Items ?? []).flatMap(item => {
      const record = asRecord(item);
      const correction = record ? correctionFromItem(record) : null;
      return correction ? [correction] : [];
    });
  }
  async updateCorrectionStatus(correctionId: string, status: CorrectionStatus, actor: string, at: string): Promise<StoredCorrection | null> {
    const current = await this.get({
      pk: `${CORRECTION_PK_PREFIX}${correctionId}`,
      sk: ENTITY_META_SK
    }, correctionFromItem, true);
    if (!current) return null;
    const statusLog = correctionHistory(current, { at, by: actor, status });
    await this.update({
      pk: `${CORRECTION_PK_PREFIX}${correctionId}`,
      sk: ENTITY_META_SK,
      status,
      statusLog,
      updatedAt: at
    });
    return { ...current, status, statusLog };
  }
  async upsertFinanceDirect(row: FinanceDirect): Promise<void> {
    await this.update(toDirectItem(row));
  }
  async upsertFinanceOutside(row: FinanceOutside): Promise<void> {
    await this.update(toOutsideItem(row));
  }
  async listFinance(cycle: number): Promise<{ direct: FinanceDirect[]; outside: FinanceOutside[]; }> {
    const items = await this.queryIndex(`FINANCE#${cycle}`);
    return { direct: decodeRows(items, fromDirectItem), outside: decodeRows(items, fromOutsideItem) };
  }
  async getTotalsWatermark(): Promise<TotalsWatermark | null> {
    return await this.get({ pk: TOTALS_INGEST_PK, sk: INGEST_SK }, fromTotalsWatermark, true);
  }
  async saveTotalsWatermark(watermark: TotalsWatermark): Promise<void> {
    await this.update({
      pk: TOTALS_INGEST_PK,
      sk: INGEST_SK,
      entityType: "totalsWatermark",
      source: watermark.source,
      lastRunAt: watermark.lastRunAt,
      lastStatus: watermark.lastStatus,
      lastError: watermark.lastError,
      httpStatus: watermark.httpStatus,
      retryAfterMs: watermark.retryAfterMs,
      candidatesSeen: watermark.candidatesSeen,
      directUpserted: watermark.directUpserted,
      periodsUpserted: watermark.periodsUpserted,
      outsideUpserted: watermark.outsideUpserted,
      cursorCycle: watermark.cursorCycle,
      cursorCandidateId: watermark.cursorCandidateId,
      updatedAt: watermark.updatedAt
    });
  }
  async markCandidateSuperseded(candidateId: string, supersededBy: string): Promise<void> {
    await this.client.send(new UpdateCommand({
      TableName: this.tableName,
      Key: entityKeys.candidate(candidateId),
      UpdateExpression: "SET #supersededBy = :supersededBy",
      ExpressionAttributeNames: { "#supersededBy": "supersededBy", "#pk": "pk" },
      ExpressionAttributeValues: { ":supersededBy": supersededBy },
      ConditionExpression: "attribute_exists(#pk)"
    }));
  }
  private async update(item: Record<string, unknown>, conditionExpression?: string): Promise<void> {
    const { pk, sk, ...attributes } = item;
    if (typeof pk !== "string" || typeof sk !== "string") {
      throw new Error("Item is missing pk or sk");
    }
    const expression = buildSetExpression(attributes);
    await this.client.send(new UpdateCommand({
      TableName: this.tableName,
      Key: { pk, sk },
      ...expression,
      ...(conditionExpression ? { ConditionExpression: conditionExpression } : {})
    }));
  }
  private async get<T>(key: {
    pk: string;
    sk: string;
  }, decode: (row: Record<string, unknown>) => T | null, consistent = false): Promise<T | null> {
    const signal = readAbort.getStore();
    throwIfAborted(signal);
    const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: key, ConsistentRead: consistent }), signal ? { abortSignal: signal } : {});
    const item = asRecord(result.Item);
    return item ? decode(item) : null;
  }
  private queryIndex(partition: string) {
    return this.queryAll({
      IndexName: GSI1.name,
      KeyConditionExpression: "#gsi1pk = :gsi1pk",
      ExpressionAttributeNames: { "#gsi1pk": GSI1.partition },
      ExpressionAttributeValues: { ":gsi1pk": partition }
    });
  }
  private async queryAll(input: {
    IndexName?: string;
    KeyConditionExpression: string;
    ExpressionAttributeNames: Record<string, string>;
    ExpressionAttributeValues: Record<string, unknown>;
  }): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = [];
    let startKey: Record<string, unknown> | undefined;
    const signal = readAbort.getStore();
    do {
      throwIfAborted(signal);
      const result = await this.client.send(new QueryCommand({
        TableName: this.tableName,
        ...input,
        ExclusiveStartKey: startKey
      }), signal ? { abortSignal: signal } : {});
      for (const item of result.Items ?? []) {
        const record = asRecord(item);
        if (record) items.push(record);
      }
      startKey = result.LastEvaluatedKey;
    } while (startKey);
    return items;
  }
}

function decodeRows<T>(items: Record<string, unknown>[], decode: (item: Record<string, unknown>) => T | null): T[] {
  return items.map(decode).filter((row): row is T => row !== null);
}

export function isLiveRepository(repo: object): boolean {
  return "liveReads" in repo && (repo as { liveReads?: boolean; }).liveReads === true;
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return;
  const error = new Error("The operation was aborted");
  error.name = "AbortError";
  throw error;
}

function correctionFromItem(item: Record<string, unknown>): StoredCorrection | null {
  if (typeof item.correctionId !== "string" || typeof item.note !== "string") return null;
  const createdAt = typeof item.createdAt === "string" ? item.createdAt : typeof item.updatedAt === "string" ? item.updatedAt : null;
  if (!createdAt) return null;
  return {
    correctionId: item.correctionId,
    raceId: typeof item.raceId === "string" ? item.raceId : null,
    candidateId: typeof item.candidateId === "string" ? item.candidateId : null,
    note: item.note,
    createdAt,
    status: parseCorrectionStatus(item.status),
    statusLog: readStatusLog(item.statusLog, createdAt)
  };
}

function readStatusLog(value: unknown, createdAt: string): CorrectionEvent[] {
  if (!Array.isArray(value)) return [{ at: createdAt, by: "public", status: "new" }];
  const events = value.flatMap(entry => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (typeof record.at !== "string") return [];
    return [{ at: record.at, by: typeof record.by === "string" ? record.by : "public", status: parseCorrectionStatus(record.status) }];
  });
  return events.length > 0 ? events : [{ at: createdAt, by: "public", status: "new" }];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isConditionFailure(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "ConditionalCheckFailedException";
}

function correctionFields(row: StoredCorrection) {
  const initial: CorrectionEvent = { at: row.createdAt, by: "public", status: "new" };
  return { status: row.status ?? "new", statusLog: row.statusLog?.length ? row.statusLog : [initial] };
}

function correctionLimit(limit: number) {
  return Math.min(Math.max(Math.floor(limit), 1), 100);
}

function correctionHistory(row: StoredCorrection, event: CorrectionEvent) {
  return [...row.statusLog, event].slice(-20);
}

function select<T>(rows: Map<string, T>, include: (row: T) => boolean, order: (a: T, b: T) => number) {
  return [...rows.values()].filter(include).sort(order).map(row => clone(row));
}
export class MemoryVoterRepository implements VoterRepository {
  private readonly races = new Map<string, Race>();
  private readonly candidates = new Map<string, Candidate>();
  private readonly filings = new Map<string, Filing>();
  private readonly superseded = new Set<string>();
  private watermark: IngestWatermark | null = null;
  readonly corrections: StoredCorrection[] = [];
  private readonly financeDirect: FinanceDirect[] = [];
  private readonly financeOutside: FinanceOutside[] = [];
  private totalsWatermark: TotalsWatermark | null = null;
  async upsertRace(race: Race): Promise<void> {
    this.races.set(entityKeys.race(race.raceId).pk, clone(race));
  }
  async upsertCandidate(candidate: Candidate): Promise<CandidateUpsertResult> {
    const existing = this.candidates.get(entityKeys.candidate(candidate.candidateId).pk);
    if (existing?.sourceLoadedAt && candidate.sourceLoadedAt && existing.sourceLoadedAt > candidate.sourceLoadedAt) {
      return "kept-newer";
    }
    this.candidates.set(entityKeys.candidate(candidate.candidateId).pk, clone(candidate));
    return "applied";
  }
  async upsertFiling(filing: Filing): Promise<void> {
    this.filings.set(`${filing.candidateId}#${filing.filingId}`, clone(filing));
  }
  async getRace(raceId: string): Promise<Race | null> {
    return clone(this.races.get(entityKeys.race(raceId).pk) ?? null);
  }
  async listRacesByCycle(cycle: number): Promise<Race[]> {
    return select(this.races, race => raceMatchesCycle(race, cycle), (a, b) => a.raceId.localeCompare(b.raceId));
  }
  async getCandidate(candidateId: string): Promise<Candidate | null> {
    if (this.superseded.has(candidateId)) return null;
    return clone(this.candidates.get(entityKeys.candidate(candidateId).pk) ?? null);
  }
  async listCandidatesForRace(raceId: string): Promise<Candidate[]> {
    return select(this.candidates, candidate => candidate.raceId === raceId && !this.superseded.has(candidate.candidateId), (a, b) => a.displayName.localeCompare(b.displayName));
  }
  async listFilingsForCandidate(candidateId: string): Promise<Filing[]> {
    return select(this.filings, filing => filing.candidateId === candidateId, (a, b) => {
      const left = a.fecLoadTimestamp ?? "";
      const right = b.fecLoadTimestamp ?? "";
      if (left !== right) return left.localeCompare(right);
      return a.filingId.localeCompare(b.filingId);
    });
  }
  async getWatermark(): Promise<IngestWatermark | null> {
    return clone(this.watermark);
  }
  async saveWatermark(watermark: IngestWatermark): Promise<void> {
    this.watermark = clone(watermark);
  }
  async saveCorrection(correction: StoredCorrection): Promise<void> {
    this.corrections.push(clone({ ...correction, ...correctionFields(correction) }));
  }
  async updateCorrectionStatus(correctionId: string, status: CorrectionStatus, actor: string, at: string): Promise<StoredCorrection | null> {
    const current = this.corrections.find(item => item.correctionId === correctionId);
    if (!current) return null;
    current.status = status;
    current.statusLog = correctionHistory(current, { at, by: actor, status });
    return clone(current);
  }
  async upsertFinanceDirect(row: FinanceDirect): Promise<void> {
    const index = this.financeDirect.findIndex(item => item.cycle === row.cycle && item.candidateId === row.candidateId && item.scope === row.scope && item.committeeId === row.committeeId && item.coverageEnd === row.coverageEnd && item.fileNumber === row.fileNumber);
    if (index >= 0) this.financeDirect[index] = clone(row);else this.financeDirect.push(clone(row));
  }
  async upsertFinanceOutside(row: FinanceOutside): Promise<void> {
    const index = this.financeOutside.findIndex(item => item.cycle === row.cycle && item.candidateId === row.candidateId && item.committeeId === row.committeeId && item.support === row.support);
    if (index >= 0) this.financeOutside[index] = clone(row);else this.financeOutside.push(clone(row));
  }
  async listFinance(cycle: number): Promise<{ direct: FinanceDirect[]; outside: FinanceOutside[]; }> {
    return {
      direct: this.financeDirect.filter(row => row.cycle === cycle).map(row => clone(row)),
      outside: this.financeOutside.filter(row => row.cycle === cycle).map(row => clone(row))
    };
  }
  async getTotalsWatermark(): Promise<TotalsWatermark | null> {
    return clone(this.totalsWatermark);
  }
  async saveTotalsWatermark(watermark: TotalsWatermark): Promise<void> {
    this.totalsWatermark = clone(watermark);
  }
  async listCorrections(limit = 50): Promise<StoredCorrection[]> {
    const cap = correctionLimit(limit);
    return [...this.corrections].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.correctionId.localeCompare(a.correctionId)).slice(0, cap).map(item => clone(item));
  }
  async markCandidateSuperseded(candidateId: string, supersededBy: string): Promise<void> {
    if (!this.candidates.has(entityKeys.candidate(candidateId).pk)) return;
    if (!supersededBy.trim()) return;
    this.superseded.add(candidateId);
  }
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

export function logReadError(operation: string, error: unknown): void {
  const name = error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`DynamoDB ${operation} failed: ${name}: ${message}`);
}
export const readRacePartition = memoizeRead((cycle: number) => createDynamoRepository().listRacesByCycle(cycle), error => logReadError("listRacesByCycle", error));

export async function listRacesForCycles(repo: Pick<VoterRepository, "listRacesByCycle">, cycles: readonly number[]): Promise<Array<{
  cycle: number;
  races: Race[];
}>> {
  const groups = await Promise.all(cycles.map(async cycle => ({ cycle, races: await loadCycleRaces(repo, cycle) })));
  return groups.filter(group => group.races.length > 0);
}
type RaceReader = Pick<VoterRepository, "listRacesByCycle">;

export async function loadStoredRaces(repo: RaceReader, cycles: readonly number[]) {
  const groups = await Promise.all(cycles.map(year => repo.listRacesByCycle(year)));
  return visibleRaces(groups.flat());
}

export function filterRaces(races: readonly Race[], { state, office }: ExpectedRaceFilter) {
  return races.filter(race => (!state || race.state === state) && (!office || race.office === office));
}

export async function loadPublicCandidate(repo: Pick<VoterRepository, "getCandidate">, id: string) {
  const candidate = await repo.getCandidate(id);
  return candidate ? presentCandidate(candidate) : null;
}

export async function storedCycle(repo: RaceReader, cycle: number) {
  return (await loadStoredRaces(repo, [cycle])).filter(row => raceMatchesCycle(row, cycle));
}

export async function loadCycleRaces(repo: Pick<VoterRepository, "listRacesByCycle">, cycle: number): Promise<Race[]> {
  const stored = await storedCycle(repo, cycle);
  return appendExpectedRaces(stored, [cycle]).map(signalRace);
}
export const readRace = cache((raceId: string) => loadVisibleRace(createDynamoRepository(), raceId));

async function loadCleanCandidate(repo: Pick<VoterRepository, "getCandidate">, candidateId: string) {
  const candidate = await repo.getCandidate(candidateId);
  return candidate ? cleanCandidate(candidate) : null;
}
export const readCandidate = cache((candidateId: string) => loadCleanCandidate(createDynamoRepository(), candidateId));
export const readWatermark = cache(() => createDynamoRepository().getWatermark());

export async function loadCandidateFilings(repo: Pick<VoterRepository, "listFilingsForCandidate">, candidateId: string) {
  return collapseIdenticalFilings(await repo.listFilingsForCandidate(candidateId));
}

export async function loadRaceIndex(repo: Pick<VoterRepository, "listRacesByCycle">, cycles: readonly number[], filter: ExpectedRaceFilter) {
  const rows = await loadStoredRaces(repo, cycles);
  return filterRaces(appendExpectedRaces(rows, cycles, filter), filter);
}

export function sortFilings(filings: readonly Filing[]): Filing[] {
  return [...filings].sort((a, b) => {
    const byLoad = (b.fecLoadTimestamp ?? "").localeCompare(a.fecLoadTimestamp ?? "");
    if (byLoad !== 0) return byLoad;
    return b.filingId.localeCompare(a.filingId);
  });
}
const DAY_MS = 86_400_000;
const COUNTER_TIMEOUT_MS = 1_500;
export const DAILY_LIMIT_MESSAGE = "Ask is busy today. Try again tomorrow.";
type CounterClient = {
  send(command: UpdateCommand, options: { abortSignal: AbortSignal; }): Promise<{ Attributes?: Record<string, unknown>; }>;
};
let client: CounterClient | undefined;

function createCounterLimiter({ scope, limit, windowMs, failOpen }: {
  scope: string;
  limit: number;
  windowMs: number;
  failOpen: boolean;
}, env: Record<string, string | undefined> = process.env, dynamo: CounterClient = client ??= DynamoDBDocumentClient.from(new DynamoDBClient({
  region: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1"
}))): RateLimiter {
  const table = usersTableName(env);
  return {
    async take(key, nowMs) {
      const start = Math.floor(nowMs / windowMs) * windowMs;
      const end = start + windowMs;
      const retryAfterSeconds = Math.ceil((end - nowMs) / 1000);
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error("Counter write timed out"));
          }, COUNTER_TIMEOUT_MS);
        });
        const write = dynamo.send(new UpdateCommand({
          TableName: table,
          Key: {
            pk: key ? `LIMIT#${scope}#${key}` : `LIMIT#${scope}`,
            sk: !key && windowMs === DAY_MS ? new Date(start).toISOString().slice(0, 10) : String(start)
          },
          UpdateExpression: "SET #ttl = if_not_exists(#ttl, :exp) ADD hits :one",
          ExpressionAttributeNames: { "#ttl": "ttl" },
          ExpressionAttributeValues: { ":exp": Math.ceil(end / 1000), ":one": 1 },
          ReturnValues: "UPDATED_NEW"
        }), { abortSignal: controller.signal });
        void write.catch(() => {});
        const { Attributes } = await Promise.race([write, timeout]);
        const hits = Attributes?.hits;
        if (typeof hits !== "number") throw new Error("Missing counter value");
        return hits <= limit ? { ok: true } : { ok: false, retryAfterSeconds };
      } catch {
        console.warn(`Counter unavailable: ${scope}`);
        return failOpen ? { ok: true } : { ok: false, retryAfterSeconds };
      } finally {
        clearTimeout(timer);
      }
    }
  };
}

export function createAiLimits(env: Record<string, string | undefined> = process.env, dynamo?: CounterClient): {
  perIp: RateLimiter;
  daily: RateLimiter;
} {
  const configuredCap = Number(env.CANDATE_AI_DAILY_CAP);
  const dailyCap = Number.isSafeInteger(configuredCap) && configuredCap > 0 ? configuredCap : 2000;
  const { limit, windowMs } = rateLimitSettings(env);
  const daily = createCounterLimiter({ scope: "ai#daily", limit: dailyCap, windowMs: DAY_MS, failOpen: false }, env, dynamo);
  return {
    perIp: createCounterLimiter({ scope: "ip", limit, windowMs, failOpen: true }, env, dynamo),
    daily: {
      take: (_key, nowMs) => daily.take("", nowMs)
    }
  };
}

export function createCorrectionLimits(env = process.env, dynamo?: CounterClient) {
  return {
    perIp: createCounterLimiter({ scope: "corrections#ip", limit: 5, windowMs: 3_600_000, failOpen: true }, env, dynamo),
    daily: createCounterLimiter({ scope: "corrections#daily", limit: 200, windowMs: DAY_MS, failOpen: false }, env, dynamo)
  };
}
type RateLimitDecision = { ok: true; } | { ok: false; retryAfterSeconds: number; };
export type RateLimiter = { take(key: string, nowMs: number): RateLimitDecision | Promise<RateLimitDecision>; };

export function createRateLimiter(config: { limit: number; windowMs: number; }): { take(key: string, nowMs: number): RateLimitDecision; } {
  const hits = new Map<string, number[]>();
  return {
    take(key, nowMs) {
      const windowStart = nowMs - config.windowMs;
      const recent = (hits.get(key) ?? []).filter(stamp => stamp > windowStart);
      if (recent.length >= config.limit) {
        const oldest = recent[0] ?? nowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + config.windowMs - nowMs) / 1000));
        hits.set(key, recent);
        return { ok: false, retryAfterSeconds };
      }
      recent.push(nowMs);
      hits.set(key, recent);
      if (hits.size > 5000) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
      return { ok: true };
    }
  };
}

export function trustedClientAddress(request: Request): string {
  const hops = (request.headers.get("x-forwarded-for") ?? "").split(",");
  const candidate = (hops.at(-2) ?? hops[0]).trim();
  return isIP(candidate) ? candidate : "unknown";
}
const DEFAULT_RATE_LIMIT = 20;
const DEFAULT_RATE_WINDOW_SECONDS = 60;

function rateLimitSettings(env: Record<string, string | undefined>): { limit: number; windowMs: number; } {
  return {
    limit: boundedInt(env.CANDATE_CHAT_RATE_LIMIT, DEFAULT_RATE_LIMIT, 1, 1000),
    windowMs: boundedInt(env.CANDATE_CHAT_RATE_WINDOW_SECONDS, DEFAULT_RATE_WINDOW_SECONDS, 1, 3600) * 1000
  };
}

export function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value == null || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value.trim())) return fallback;
  const parsed = Number(value.trim());
  if (parsed < min || parsed > max) return fallback;
  return parsed;
}
type CheckTarget = "race" | "candidate";
type RecordCheck = { targetType: CheckTarget; targetId: string; checkedAt: string; note: string | null; by: string; };

export function parseCheckTarget(value: unknown): CheckTarget | null {
  if (value === "race" || value === "candidate") return value;
  return null;
}

export function parseCheckId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/.test(text)) return null;
  return text;
}

export function parseCheckNote(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 280) return null;
  return text;
}

function checkPartition(targetType: CheckTarget, targetId: string): string {
  return `CHECK#${targetType}#${targetId}`;
}
export const FEATURE_STATUSES = ["working", "demo", "awaiting content", "planned"] as const;
type FeatureStatus = (typeof FEATURE_STATUSES)[number];
type FeatureRecord = { id: string; name: string; status: FeatureStatus; note: string; };
export const FEATURES: readonly FeatureRecord[] = [{
  id: "form2",
  name: "FEC Form 2 names and filings",
  status: "working",
  note: "OpenFEC ingest about every 6 hours."
}, { id: "contests", name: "House and Senate contest list", status: "working", note: "Even-year structure plus stored filings." }, { id: "zip", name: "ZIP to House district", status: "working", note: "Census. Not a full ballot." }, { id: "map", name: "District shapes", status: "working", note: "Census 120th districts, January 1, 2026." }, {
  id: "finance",
  name: "Fundraising totals",
  status: "working",
  note: "OpenFEC candidate totals and Schedule E aggregates. Not added together."
}, {
  id: "accounts",
  name: "Sign-in and saved follows",
  status: "working",
  note: "Cognito and candate-voter-users. Email delivery is planned."
}, { id: "measures", name: "Ballot measures", status: "demo", note: "Sample layout. Not a certified question." }, { id: "polls", name: "Polls", status: "demo", note: "No pollster feed." }, { id: "news", name: "News", status: "demo", note: "Sample cards." }, {
  id: "photos",
  name: "Photos, biography, and issues",
  status: "awaiting content",
  note: "Not invented. Admin can upload approved images and copy."
}, {
  id: "legal",
  name: "Ownership, funding, and affiliations",
  status: "awaiting content",
  note: "Shown only after an admin saves approved text."
}, { id: "ballot", name: "Ballot qualification", status: "planned", note: "A filing is not a place on the ballot." }, {
  id: "local",
  name: "State, county, city, judicial, and school",
  status: "awaiting content",
  note: "Kentucky templates only. elect.ky.gov returned HTTP 403, so no names were copied."
}];

export function mediaBucketName(env: Record<string, string | undefined> = process.env): string | null {
  const name = env.CANDATE_MEDIA_BUCKET?.trim() ?? "";
  return name || null;
}

export function brandObjectKey(slot: MediaSlot, contentType: string): string | null {
  const ext = extensionForType(contentType);
  if (!ext) return null;
  return `brand/${slot}/${randomUUID()}.${ext}`;
}
let mediaClient: S3Client | null = null;

function s3(): S3Client {
  if (!mediaClient) {
    const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";
    mediaClient = new S3Client({ region });
  }
  return mediaClient;
}

export async function presignBrandUpload(input: { bucket: string; key: string; contentType: string; }): Promise<string> {
  const command = new PutObjectCommand({ Bucket: input.bucket, Key: input.key, ContentType: input.contentType });
  return getSignedUrl(s3(), command, { expiresIn: 120 });
}

export async function readBrandObject(bucket: string, key: string): Promise<{ body: Uint8Array; contentType: string; } | null> {
  const result = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!result.Body) return null;
  const bytes = await result.Body.transformToByteArray();
  return { body: bytes, contentType: result.ContentType ?? "application/octet-stream" };
}
const CONTENT_PK = "CONTENT#site";
const CONTENT_SK = "META";
let contentClient: DynamoDBDocumentClient | null = null;

function getContentClient(): DynamoDBDocumentClient {
  if (contentClient) return contentClient;
  contentClient = documentClient();
  return contentClient;
}

export async function getSiteCopy(): Promise<SiteCopy> {
  const result = await getContentClient().send(new GetCommand({ TableName: tableNameFromEnv(), Key: { pk: CONTENT_PK, sk: CONTENT_SK } }));
  return copyFromItem(result.Item ?? null);
}

export async function saveSiteCopy(copy: SiteCopy): Promise<void> {
  const item: Record<string, unknown> = {
    pk: CONTENT_PK,
    sk: CONTENT_SK,
    entityType: "site-copy",
    updatedAt: copy.updatedAt,
    updatedBy: copy.updatedBy,
    logoKey: copy.logoKey,
    heroKey: copy.heroKey,
    founderKey: copy.founderKey
  };
  for (const field of COPY_FIELDS) item[field] = copy[field];
  await getContentClient().send(new PutCommand({ TableName: tableNameFromEnv(), Item: item }));
}

export async function loadSiteCopy(): Promise<SiteCopy> {
  try {
    return await getSiteCopy();
  } catch (error) {
    console.error("site copy read failed:", error instanceof Error ? error.name : "Error");
    return emptySiteCopy();
  }
}

export async function addCheck(check: RecordCheck): Promise<void> {
  await getContentClient().send(new PutCommand({
    TableName: tableNameFromEnv(),
    Item: {
      pk: checkPartition(check.targetType, check.targetId),
      sk: check.checkedAt,
      entityType: "record-check",
      targetType: check.targetType,
      targetId: check.targetId,
      checkedAt: check.checkedAt,
      note: check.note,
      by: check.by
    }
  }));
}
const DEFAULT_USERS_TABLE = "candate-voter-users";

export function usersTableName(env: Record<string, string | undefined> = process.env): string {
  return env.CANDATE_USERS_TABLE?.trim() || DEFAULT_USERS_TABLE;
}
