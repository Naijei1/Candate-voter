import type { VerifiedUser } from "./session";
import {
  withBasePath,
  FOLLOW_LIMIT,
  followSortKey,
  isAlertFollow,
  parseFollowId,
  parseFollowType,
  type Follow,
  type FollowType,
  userPartition,
  nameKey,
  plainText
} from "./site";
import {
  cyclesFromEnv,
  houseDistrictDigitClass,
  isFederalRaceIdFor,
  loadPublicCandidates,
  stateConfig,
  type PublicCandidate,
  hasPlace,
  sanitizePlace,
  type Preferences
} from "./model";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { usersTableName, createDynamoRepository, documentClient, type VoterRepository } from "./store";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { kyBallot, kyPerson, stanceIssues } from "./view";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  GetSubscriptionAttributesCommand,
  PublishCommand,
  SNSClient,
  SetSubscriptionAttributesCommand,
  SubscribeCommand,
  UnsubscribeCommand
} from "@aws-sdk/client-sns";

import { type FinanceDirect } from "./finance";
export * from "./session";
export { usersTableName };
const issueIds = new Set(stanceIssues().map(({ id }) => id));

export function validIssues(input: unknown): string[] {
  return Array.isArray(input) ? [...new Set(input.filter((id): id is string => typeof id === "string" && issueIds.has(id)))] : [];
}

export function kyPlace(input: unknown): Preferences["geography"] {
  const place = sanitizePlace(input);
  if (!hasPlace(place) || place.state && place.state !== "KY") return null;
  if (place.district && !/^0[1-6]$/.test(place.district)) return null;
  return { ...place, state: "KY" };
}
let cached: DynamoDBDocumentClient | null = null;

export function usersClient(): DynamoDBDocumentClient {
  if (cached) return cached;
  cached = documentClient();
  return cached;
}

export async function withFollowLock<T>(sub: string, action: () => Promise<T>): Promise<T> {
  const key = { pk: userPartition(sub), sk: "ALERT_LOCK" };
  const owner = randomUUID();
  const now = Date.now();
  await usersClient().send(new PutCommand({
    TableName: usersTableName(),
    Item: { ...key, owner, lockedUntil: now + 120_000 },
    ConditionExpression: "attribute_not_exists(pk) OR lockedUntil < :now",
    ExpressionAttributeValues: { ":now": now }
  }));
  try {
    return await action();
  } finally {
    await usersClient().send(new DeleteCommand({
      TableName: usersTableName(),
      Key: key,
      ConditionExpression: "#owner = :owner",
      ExpressionAttributeNames: { "#owner": "owner" },
      ExpressionAttributeValues: { ":owner": owner }
    }));
  }
}

export async function listFollows(userId: string): Promise<Follow[]> {
  const items: Record<string, unknown>[] = [];
  let cursor: Record<string, unknown> | undefined;
  do {
    const result = await usersClient().send(new QueryCommand({
      TableName: usersTableName(),
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
      ExpressionAttributeValues: { ":pk": userPartition(userId), ":prefix": "FOLLOW#" },
      ExclusiveStartKey: cursor,
      ConsistentRead: true
    }));
    items.push(...(result.Items ?? []));
    cursor = result.LastEvaluatedKey;
  } while (cursor);
  return items.flatMap(item => {
    if (item.targetType !== "race" && item.targetType !== "candidate" && item.targetType !== "jurisdiction" && item.targetType !== "measure" && item.targetType !== "issue") {
      return [];
    }
    if (typeof item.targetId !== "string" || typeof item.createdAt !== "string") return [];
    return [{ userId, targetType: item.targetType, targetId: item.targetId, createdAt: item.createdAt }];
  });
}

async function saveFollow(follow: Follow): Promise<void> {
  await usersClient().send(new PutCommand({
    TableName: usersTableName(),
    Item: {
      pk: userPartition(follow.userId),
      sk: followSortKey(follow.targetType, follow.targetId),
      targetType: follow.targetType,
      targetId: follow.targetId,
      createdAt: follow.createdAt
    }
  }));
}

async function deleteFollow(userId: string, type: FollowType, id: string): Promise<void> {
  await usersClient().send(new DeleteCommand({
    TableName: usersTableName(),
    Key: { pk: userPartition(userId), sk: followSortKey(type, id) }
  }));
}
export type NewsFeed = { states: string[]; categories: string[]; };

function emptyNewsFeed(): NewsFeed {
  return { states: [], categories: [] };
}

export async function getNewsFeed(userId: string): Promise<NewsFeed> {
  const result = await usersClient().send(new GetCommand({ TableName: usersTableName(), Key: { pk: userPartition(userId), sk: "FEED" } }));
  return newsFeedFromItem(result.Item ?? null);
}

export async function saveNewsFeed(userId: string, feed: NewsFeed): Promise<void> {
  await usersClient().send(new PutCommand({
    TableName: usersTableName(),
    Item: { pk: userPartition(userId), sk: "FEED", states: feed.states, categories: feed.categories }
  }));
}

function newsFeedFromItem(item: Record<string, unknown> | null): NewsFeed {
  if (!item) return emptyNewsFeed();
  const states = Array.isArray(item.states) ? item.states.filter((value): value is string => typeof value === "string" && /^[A-Z]{2}$/.test(value)) : [];
  const categories = Array.isArray(item.categories) ? item.categories.filter((value): value is string => typeof value === "string" && value.length > 0 && value.length < 80) : [];
  return { states, categories };
}

function preferencesFromItem(item?: Record<string, unknown>): Preferences {
  return { geography: kyPlace(item?.geography), issues: Array.isArray(item?.issues) ? validIssues(item.issues) : null };
}

export async function getPreferences(userId: string): Promise<Preferences> {
  const result = await usersClient().send(new GetCommand({
    TableName: usersTableName(),
    Key: { pk: userPartition(userId), sk: "PREFERENCES" },
    ConsistentRead: true
  }));
  return preferencesFromItem(result.Item);
}

export async function savePreferences(userId: string, values: Partial<Preferences>, seedIssues = false): Promise<Preferences> {
  const assignments = Object.keys(values).map(name => name === "issues" && seedIssues ? "issues = if_not_exists(issues, :issues)" : `${name} = :${name}`);
  if (!assignments.length) return getPreferences(userId);
  const result = await usersClient().send(new UpdateCommand({
    TableName: usersTableName(),
    Key: { pk: userPartition(userId), sk: "PREFERENCES" },
    UpdateExpression: `SET ${assignments.join(", ")}`,
    ExpressionAttributeValues: Object.fromEntries(Object.entries(values).map(([name, value]) => [`:${name}`, value])),
    ReturnValues: "ALL_NEW"
  }));
  return preferencesFromItem(result.Attributes);
}

export async function changeFollow(userId: string, body: Record<string, unknown> | null, remove: boolean): Promise<"ok" | "bad_request" | "follow_limit"> {
  const targetType = parseFollowType(body?.targetType);
  const targetId = parseFollowId(body?.targetId);
  if (!targetType || !targetId) return "bad_request";
  return withFollowLock(userId, async () => {
    if (!remove && isAlertFollow(targetType)) {
      const follows = (await listFollows(userId)).filter(follow => isAlertFollow(follow.targetType));
      const alreadyFollows = follows.some(follow => follow.targetType === targetType && follow.targetId === targetId);
      if (!alreadyFollows && follows.length >= FOLLOW_LIMIT) return "follow_limit";
    }
    await changeAlertFollows(userId, async () => {
      if (remove) await deleteFollow(userId, targetType, targetId);else await saveFollow({
        userId,
        targetType,
        targetId,
        createdAt: new Date().toISOString()
      });
    });
    return "ok";
  });
}
const state = stateConfig();
const federalCandidateId = new RegExp(`^[SH]\\d${state.code}\\d{5}$`);
export const SOS_SENATE = state.filings.href;
const SOS_HOUSE = "https://web.sos.ky.gov/candidatefilings/Default.aspx?id=4";
type AlertEvent = { id: string; subject: string; source: string; page: string; follow: string[]; };
export type SosFiling = { id: string; raceId: string; name: string; filed: string; sourceUrl: string; };

function officialUrl(value: unknown, domain: string): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === domain || url.hostname.endsWith(`.${domain}`)) ? url.href : null;
  } catch {
    return null;
  }
}

function candidateTargets(id: string): string[] {
  const person = kyPerson(id)?.person;
  return [...new Set([id, ...(person ? [person.id, ...person.alsoFecIds] : [])])].map(value => `candidate:${value}`);
}

export function fecReportEvents(rows: FinanceDirect[]): AlertEvent[] {
  return rows.flatMap(row => {
    const { candidateId, raceId, fileNumber, committeeId } = row;
    const name = kyPerson(candidateId)?.person.name ?? row.name;
    const source = officialUrl(row.sourceUrl, "fec.gov");
    if (row.scope !== "period" || !raceId || !isFederalRaceIdFor(state, raceId) || !name || !source || !/^C\d{8}$/.test(committeeId ?? "") || !/^\d+$/.test(fileNumber ?? "") || !federalCandidateId.test(candidateId)) return [];
    return [{
      id: `fec:${committeeId}:${fileNumber}`,
      subject: `New FEC report: ${name}`,
      source,
      page: withBasePath(`/candidates/${kyPerson(candidateId)?.person.id ?? candidateId}`),
      follow: [`race:${raceId}`, ...candidateTargets(candidateId)]
    }];
  });
}

export function parseSosFilings(html: string, listUrl: string): SosFiling[] {
  const year = /<option selected="selected"[^>]*>\s*(\d{4})[^<]*Election\s*<\/option>/i.exec(html)?.[1];
  if (!year || !html.includes('id="ctl00_MainContent_pOfficeResults"')) throw new Error("Unrecognized Kentucky SOS filing list");
  const active = html.split(/<summary[^>]*wdd-header/i)[0];
  const filings: SosFiling[] = [];
  for (const row of active.matchAll(/<tr\b[^>]*class="boldleft"[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match => match[1]);
    if (cells.length !== 6) throw new Error("Unrecognized Kentucky SOS filing row");
    const person = /<a\b[^>]*href="Default\.aspx\?cand=(\d+)"[^>]*>([\s\S]*?)<\/a>/i.exec(cells[0]);
    const office = plainText(cells[2]);
    const digits = houseDistrictDigitClass(state);
    const district = digits ? new RegExp(`[?;&]district=([${digits}])\\b`, "i").exec(cells[3])?.[1] : undefined;
    const raceId = office === "US Senator" ? `${year}-senate-${state.code}` : office === "US Representative" && district ? `${year}-house-${state.code}-0${district}` : null;
    const filed = plainText(cells[5]);
    if (!person || !raceId || !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(filed)) continue;
    filings.push({
      id: person[1],
      name: plainText(person[2]),
      raceId,
      filed,
      sourceUrl: new URL(`Default.aspx?cand=${person[1]}`, listUrl).href
    });
  }
  return filings;
}

export function sosEvents(rows: SosFiling[], roster: PublicCandidate[] = []): AlertEvent[] {
  return rows.map(row => {
    const filedName = nameKey(row.name);
    const matches = kyBallot(row.raceId)?.people.filter(({ name }) => nameKey(name) === filedName);
    const person = matches?.length === 1 ? matches[0] : null;
    const stored = person ? [] : roster.filter(candidate => candidate.raceId === row.raceId && nameKey(candidate.displayName) === filedName);
    const candidate = stored.length === 1 ? stored[0] : null;
    const profile = person?.id ?? candidate?.candidateId;
    const candidateIds = candidate?.alternateFilings.map(({ candidateId }) => candidateId) ?? [];
    if (profile) candidateIds.unshift(profile);
    return {
      id: `sos:${row.id}`,
      subject: `New candidate filing: ${row.name}`,
      source: row.sourceUrl,
      page: withBasePath(profile ? `/candidates/${encodeURIComponent(profile)}` : `/races/${row.raceId}`),
      follow: [...new Set([`race:${row.raceId}`, ...candidateIds.flatMap(candidateTargets)])]
    };
  });
}

export function certifiedEvents(value: unknown): AlertEvent[] {
  if (!value || typeof value !== "object") return [];
  const document = value as Record<string, unknown>;
  const races = Array.isArray(value) ? value : document.races;
  if (!races || typeof races !== "object") return [];
  return Object.entries(races).flatMap(([key, item]: [string, unknown]) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const raceId = typeof row.raceId === "string" ? row.raceId : key;
    const source = officialUrl(row.sourceUrl ?? document.sourceUrl, "ky.gov");
    if (!isFederalRaceIdFor(state, raceId) || row.status !== "certified" || !source) return [];
    const primary = row.election === "primary";
    if (primary && (typeof row.party !== "string" || !row.party)) return [];
    if (row.election != null && row.election !== "general" && !primary) return [];
    const candidateIds = Array.isArray(row.candidates) ? row.candidates.flatMap(candidate => {
      const id = candidate?.candidateId;
      return typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id) ? [id] : [];
    }) : [];
    if (!primary) candidateIds.push(...(kyBallot(raceId)?.people.map(({ id }) => id) ?? []));
    return [{
      id: primary ? `certified:${raceId}:primary:${row.party}` : `certified:${raceId}`,
      subject: "Certified results posted",
      source,
      page: withBasePath(`/races/${raceId}`),
      follow: [...new Set([`race:${raceId}`, ...candidateIds.flatMap(candidateTargets)])]
    }];
  });
}

function mergeEvents(events: AlertEvent[]): AlertEvent[] {
  const byId = new Map<string, AlertEvent>();
  for (const event of events) {
    const current = byId.get(event.id);
    if (current) current.follow = [...new Set([...current.follow, ...event.follow])];else byId.set(event.id, { ...event });
  }
  return [...byId.values()];
}

export function alertsTopic(): string | null {
  return process.env.THEVOTE_ALERTS_TOPIC_ARN?.trim() || null;
}
const clients = new Map<string, SNSClient>();

function alertsClient(topic: string): SNSClient {
  const region = topic.split(":")[3];
  if (!region) throw new Error("Invalid SNS topic ARN");
  let client = clients.get(region);
  if (!client) {
    client = new SNSClient({ region, maxAttempts: 1 });
    clients.set(region, client);
  }
  return client;
}
export const MUTED_FILTER = JSON.stringify({ follow: ["disabled"] });

export function followFilter(follows: Pick<Follow, "targetType" | "targetId">[]): string {
  const values = [...new Set(follows.flatMap(({
    targetType,
    targetId
  }) => isAlertFollow(targetType) ? [`${targetType}:${targetId}`] : []))].sort();
  return values.length ? JSON.stringify({ follow: values }) : MUTED_FILTER;
}
const CANCELED = "ALERTS#CANCELED";
const FILTERS = "ALERTS#FILTERS";
const recordKey = (sub: string) => ({ pk: userPartition(sub), sk: "EMAIL_ALERTS" });

export async function getEmailSubscription(sub: string): Promise<string | null> {
  const result = await usersClient().send(new GetCommand({ TableName: usersTableName(), Key: recordKey(sub), ConsistentRead: true }));
  return typeof result.Item?.subscriptionArn === "string" ? result.Item.subscriptionArn : null;
}

async function attributes(topic: string, arn: string) {
  try {
    return (await alertsClient(topic).send(new GetSubscriptionAttributesCommand({ SubscriptionArn: arn }))).Attributes;
  } catch (error) {
    if (error instanceof Error && error.name === "NotFoundException") return undefined;
    throw error;
  }
}

async function setFilter(topic: string, arn: string, policy: string) {
  await alertsClient(topic).send(new SetSubscriptionAttributesCommand({
    SubscriptionArn: arn,
    AttributeName: "FilterPolicy",
    AttributeValue: policy
  }));
}

export async function changeAlertFollows(sub: string, write: () => Promise<void>): Promise<void> {
  const topic = alertsTopic();
  if (!topic) return write();
  const arn = await getEmailSubscription(sub);
  if (!arn?.startsWith(`${topic}:`)) return write();
  await usersClient().send(new PutCommand({ TableName: usersTableName(), Item: { pk: FILTERS, sk: sub } }));
  await write();
  await syncEmailFilter(sub, topic, arn);
}

async function syncEmailFilter(sub: string, topic: string, arn: string | null): Promise<void> {
  if (arn?.startsWith(`${topic}:`)) {
    const current = await attributes(topic, arn);
    if (current) {
      const policy = followFilter(await listFollows(sub));
      if (current.FilterPolicy !== policy) await setFilter(topic, arn, policy);
    } else {
      await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: recordKey(sub) }));
    }
  }
  await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: { pk: FILTERS, sk: sub } }));
}

export async function setEmailAlerts(user: VerifiedUser, enabled: boolean, topic: string): Promise<void> {
  await withFollowLock(user.sub, async () => {
    const existing = await getEmailSubscription(user.sub);
    const arn = existing?.startsWith(`${topic}:`) ? existing : null;
    const current = arn ? await attributes(topic, arn) : undefined;
    if (!enabled) {
      if (arn && current) {
        if (current.PendingConfirmation === "true") {
          await usersClient().send(new PutCommand({ TableName: usersTableName(), Item: { pk: CANCELED, sk: arn, sub: user.sub } }));
          await setFilter(topic, arn, MUTED_FILTER);
        } else {
          await alertsClient(topic).send(new UnsubscribeCommand({ SubscriptionArn: arn }));
        }
      }
      await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: recordKey(user.sub) }));
      return;
    }
    if (!user.emailVerified) throw new Error("A verified email is required");
    const policy = followFilter(await listFollows(user.sub));
    const result = arn && current ? { SubscriptionArn: arn } : await alertsClient(topic).send(new SubscribeCommand({
      TopicArn: topic,
      Protocol: "email",
      Endpoint: user.email,
      ReturnSubscriptionArn: true,
      Attributes: { FilterPolicy: policy, FilterPolicyScope: "MessageAttributes" }
    }));
    const subscriptionArn = result.SubscriptionArn;
    if (!subscriptionArn?.startsWith(`${topic}:`)) throw new Error("SNS did not return a subscription ARN");
    const canceledKey = { pk: CANCELED, sk: subscriptionArn };
    const canceled = await usersClient().send(new GetCommand({ TableName: usersTableName(), Key: canceledKey, ConsistentRead: true }));
    if (canceled.Item || current && current.FilterPolicy !== policy) await setFilter(topic, subscriptionArn, policy);
    await usersClient().send(new PutCommand({ TableName: usersTableName(), Item: { ...recordKey(user.sub), subscriptionArn } }));
    if (canceled.Item) await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: canceledKey }));
  });
}

async function reconcileEmailSubscriptions(topic: string): Promise<void> {
  const results = await Promise.allSettled([forEachPending(FILTERS, async ({ sk: sub }) => {
    if (typeof sub !== "string") return;
    await withFollowLock(sub, async () => syncEmailFilter(sub, topic, await getEmailSubscription(sub)));
  }), forEachPending(CANCELED, async ({ sk: arn, sub }) => {
    if (typeof arn !== "string" || !arn.startsWith(`${topic}:`) || typeof sub !== "string") return;
    await withFollowLock(sub, async () => {
      if ((await getEmailSubscription(sub)) !== arn) {
        const current = await attributes(topic, arn);
        if (current?.PendingConfirmation === "true") return;
        if (current) await alertsClient(topic).send(new UnsubscribeCommand({ SubscriptionArn: arn }));
      }
      await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: { pk: CANCELED, sk: arn } }));
    });
  })]);
  if (results.some(result => result.status === "rejected")) throw new Error("Subscription reconciliation incomplete");
}

async function forEachPending(partition: string, handle: (item: Record<string, unknown>) => Promise<void>) {
  let cursor: Record<string, unknown> | undefined;
  let failed = false;
  do {
    const rows = await usersClient().send(new QueryCommand({
      TableName: usersTableName(),
      KeyConditionExpression: "pk = :pk",
      ExpressionAttributeValues: { ":pk": partition },
      ExclusiveStartKey: cursor
    }));
    for (const item of rows.Items ?? []) {
      try {
        await handle(item);
      } catch {
        failed = true;
      }
    }
    cursor = rows.LastEvaluatedKey;
  } while (cursor);
  if (failed) throw new Error("Pending subscriptions remain");
}
const PARTITION = "ALERTS#EVENTS";
export const DISPATCH_HEADER = "x-thevote-alerts-secret";

export function canDispatch(request: Request, expected = process.env.THEVOTE_ALERTS_SECRET): boolean {
  const provided = request.headers.get(DISPATCH_HEADER);
  return Boolean(expected && provided && timingSafeStringEqual(provided, expected));
}

async function putOnce(sk: string, fields: object): Promise<boolean> {
  try {
    await usersClient().send(new PutCommand({
      TableName: usersTableName(),
      Item: { pk: PARTITION, sk, ...fields },
      ConditionExpression: "attribute_not_exists(pk)"
    }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === "ConditionalCheckFailedException") return false;
    throw error;
  }
}

async function afterBaseline(source: string, events: AlertEvent[]): Promise<AlertEvent[]> {
  const sk = `BASELINE#${source}`;
  const result = await usersClient().send(new GetCommand({
    TableName: usersTableName(),
    Key: { pk: PARTITION, sk },
    ConsistentRead: true
  }));
  if (!result.Item) {
    if (await putOnce(sk, {
      ids: events.map(({ id }) => id),
      observedAt: new Date().toISOString()
    })) return [];
    return afterBaseline(source, events);
  }
  const existing = new Set<string>(result.Item.ids);
  return events.filter(({ id }) => !existing.has(id));
}

export async function sendNewEvents(events: AlertEvent[], claim: (event: AlertEvent) => Promise<boolean>, publish: (event: AlertEvent) => Promise<void>): Promise<number> {
  let published = 0;
  const pending = mergeEvents(events);
  for (const event of pending) {
    if (!(await claim(event))) continue;
    await publish(event);
    published += 1;
  }
  return published;
}

async function publishEvent(topic: string, event: AlertEvent): Promise<void> {
  try {
    await alertsClient(topic).send(new PublishCommand({
      TopicArn: topic,
      Subject: [...event.subject.replace(/[\r\n\t]/g, " ")].slice(0, 99).join(""),
      Message: `${event.subject}\n\n${event.source}\n${new URL(event.page, PRODUCTION_ORIGIN).href}`,
      MessageAttributes: { follow: { DataType: "String.Array", StringValue: JSON.stringify(event.follow) } }
    }));
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number; }; })?.$metadata?.httpStatusCode;
    if (status && status >= 400 && status < 500) {
      await usersClient().send(new DeleteCommand({
        TableName: usersTableName(),
        Key: {
          pk: PARTITION,
          sk: `EVENT#${event.id}`
        }
      }));
    }
    throw error;
  }
}

async function loadSos(url: string, baseline: string, repo: VoterRepository): Promise<AlertEvent[]> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(3500) });
  if (!response.ok) throw new Error(`SOS returned ${response.status}`);
  const filings = parseSosFilings(await response.text(), url);
  const detected = await afterBaseline(baseline, sosEvents(filings));
  if (!detected.length) return detected;
  const newIds = new Set(detected.map(({ id }) => id));
  const newRows = filings.filter(({ id }) => newIds.has(`sos:${id}`));
  const raceIds = [...new Set(newRows.map(({ raceId }) => raceId))];
  const roster = await Promise.all(raceIds.map(raceId => loadPublicCandidates(repo, raceId)));
  return sosEvents(newRows, roster.flat());
}

async function loadCertified(): Promise<AlertEvent[] | null> {
  try {
    const file = await readFile(join(process.cwd(), "data", "ky-certified-results.json"), "utf8");
    return certifiedEvents(JSON.parse(file));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function dispatchAlerts(topic: string): Promise<{
  published: number;
  failed: boolean;
  sources: { certified: "available" | "unavailable"; };
}> {
  const repo = createDynamoRepository();
  const [certified, ...otherSources] = await Promise.allSettled([loadCertified().then(events => events === null ? null : afterBaseline("certified", events)), ...cyclesFromEnv().map(async cycle => afterBaseline(`fec:${cycle}`, fecReportEvents((await repo.listFinance(cycle)).direct))), loadSos(SOS_SENATE, "sos:senate", repo), loadSos(SOS_HOUSE, "sos:house", repo), reconcileEmailSubscriptions(topic).then(() => [])]);
  let failed = false;
  const events = [certified, ...otherSources].flatMap(source => {
    if (source.status === "fulfilled") return source.value ?? [];
    failed = true;
    console.error("alert source failed", source.reason instanceof Error ? source.reason.name : "Error");
    return [];
  });
  const published = await sendNewEvents(events, event => putOnce(`EVENT#${event.id}`, {
    claimedAt: new Date().toISOString(),
    sourceUrl: event.source
  }), event => publishEvent(topic, event));
  const available = certified.status === "fulfilled" && certified.value !== null;
  return { published, failed, sources: { certified: available ? "available" : "unavailable" } };
}

export const PRODUCTION_ORIGIN = "https://voter.naijei.com";

export function timingSafeStringEqual(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left, "utf8").digest();
  const rightHash = createHash("sha256").update(right, "utf8").digest();
  return timingSafeEqual(leftHash, rightHash);
}
