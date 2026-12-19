import { changeAlertFollows } from "../alerts/index";
import { FOLLOW_LIMIT, isAlertFollow, parseFollowId, parseFollowType, type Follow, type FollowType, followSortKey, userPartition } from "./follow-keys";
import { randomUUID } from "node:crypto";
import { documentClient } from "../aws/clients";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { type Preferences } from "../api/contract";
import { hasPlace, sanitizePlace } from "../place/selection";
import { stanceIssues } from "../site/ky";
const issueIds = new Set(stanceIssues().map(({ id }) => id));
export function validIssues(input: unknown): string[] { return Array.isArray(input) ? [...new Set(input.filter((id): id is string => typeof id === "string" && issueIds.has(id)))] : []; }

export function kyPlace(input: unknown): Preferences["geography"] { const place = sanitizePlace(input); if (!hasPlace(place) || (place.state && place.state !== "KY")) return null;
  if (place.district && !/^0[1-6]$/.test(place.district)) return null; return { ...place, state: "KY" }; }
const DEFAULT_USERS_TABLE = "candate-voter-users";
export function usersTableName(env: Record<string, string | undefined> = process.env): string { return env.CANDATE_USERS_TABLE?.trim() || DEFAULT_USERS_TABLE; }
let cached: DynamoDBDocumentClient | null = null;
export function usersClient(): DynamoDBDocumentClient { if (cached) return cached; cached = documentClient(); return cached; }

export async function withFollowLock<T>(sub: string, action: () => Promise<T>): Promise<T> { const key = { pk: userPartition(sub), sk: "ALERT_LOCK" }; const owner = randomUUID(); const now = Date.now();
  await usersClient().send(new PutCommand({ TableName: usersTableName(), Item: { ...key, owner, lockedUntil: now + 120_000 }, ConditionExpression: "attribute_not_exists(pk) OR lockedUntil < :now", ExpressionAttributeValues: { ":now": now } }));
  try { return await action(); } finally {
    await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: key, ConditionExpression: "#owner = :owner", ExpressionAttributeNames: { "#owner": "owner" }, ExpressionAttributeValues: { ":owner": owner } })); } }

export async function listFollows(userId: string): Promise<Follow[]> { const items: Record<string, unknown>[] = []; let cursor: Record<string, unknown> | undefined; do {
    const result = await usersClient().send(new QueryCommand({ TableName: usersTableName(), KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)", ExpressionAttributeValues: { ":pk": userPartition(userId), ":prefix": "FOLLOW#" },
      ExclusiveStartKey: cursor, ConsistentRead: true })); items.push(...(result.Items ?? [])); cursor = result.LastEvaluatedKey; } while (cursor); return items.flatMap((item) => {
    if (item.targetType !== "race" && item.targetType !== "candidate" && item.targetType !== "jurisdiction" && item.targetType !== "measure" && item.targetType !== "issue") { return []; }
    if (typeof item.targetId !== "string" || typeof item.createdAt !== "string") return []; return [ { userId, targetType: item.targetType, targetId: item.targetId, createdAt: item.createdAt }, ]; }); }

async function saveFollow(follow: Follow): Promise<void> {
  await usersClient().send(new PutCommand({ TableName: usersTableName(), Item: { pk: userPartition(follow.userId), sk: followSortKey(follow.targetType, follow.targetId), targetType: follow.targetType, targetId: follow.targetId,
        createdAt: follow.createdAt } })); }
async function deleteFollow(userId: string, type: FollowType, id: string): Promise<void> { await usersClient().send(new DeleteCommand({ TableName: usersTableName(), Key: { pk: userPartition(userId), sk: followSortKey(type, id) } })); }
export type NewsFeed = { states: string[]; categories: string[]; };
function emptyNewsFeed(): NewsFeed { return { states: [], categories: [] }; }

export async function getNewsFeed(userId: string): Promise<NewsFeed> { const result = await usersClient().send(new GetCommand({ TableName: usersTableName(), Key: { pk: userPartition(userId), sk: "FEED" } }));
  return newsFeedFromItem(result.Item ?? null); }

export async function saveNewsFeed(userId: string, feed: NewsFeed): Promise<void> { await usersClient().send(new PutCommand({ TableName: usersTableName(), Item: { pk: userPartition(userId), sk: "FEED", states: feed.states,
        categories: feed.categories } })); }

function newsFeedFromItem(item: Record<string, unknown> | null): NewsFeed { if (!item) return emptyNewsFeed();
  const states = Array.isArray(item.states) ? item.states.filter((value): value is string => typeof value === "string" && /^[A-Z]{2}$/.test(value)) : [];
  const categories = Array.isArray(item.categories) ? item.categories.filter((value): value is string => typeof value === "string" && value.length > 0 && value.length < 80) : []; return { states, categories }; }
function preferencesFromItem(item?: Record<string, unknown>): Preferences { return { geography: kyPlace(item?.geography), issues: Array.isArray(item?.issues) ? validIssues(item.issues) : null }; }

export async function getPreferences(userId: string): Promise<Preferences> {
  const result = await usersClient().send(new GetCommand({ TableName: usersTableName(), Key: { pk: userPartition(userId), sk: "PREFERENCES" }, ConsistentRead: true })); return preferencesFromItem(result.Item); }

export async function savePreferences(userId: string, values: Partial<Preferences>, seedIssues = false): Promise<Preferences> {
  const assignments = Object.keys(values).map((name) => name === "issues" && seedIssues ? "issues = if_not_exists(issues, :issues)" : `${name} = :${name}`); if (!assignments.length) return getPreferences(userId);
  const result = await usersClient().send(new UpdateCommand({ TableName: usersTableName(), Key: { pk: userPartition(userId), sk: "PREFERENCES" }, UpdateExpression: `SET ${assignments.join(", ")}`,
    ExpressionAttributeValues: Object.fromEntries(Object.entries(values).map(([name, value]) => [`:${name}`, value])), ReturnValues: "ALL_NEW" })); return preferencesFromItem(result.Attributes); }

export async function changeFollow(userId: string, body: Record<string, unknown> | null, remove: boolean): Promise<"ok" | "bad_request" | "follow_limit"> { const targetType = parseFollowType(body?.targetType);
  const targetId = parseFollowId(body?.targetId); if (!targetType || !targetId) return "bad_request"; return withFollowLock(userId, async () => { if (!remove && isAlertFollow(targetType)) {
      const follows = (await listFollows(userId)).filter((follow) => isAlertFollow(follow.targetType)); const alreadyFollows = follows.some((follow) => follow.targetType === targetType && follow.targetId === targetId);
      if (!alreadyFollows && follows.length >= FOLLOW_LIMIT) return "follow_limit"; }
    await changeAlertFollows(userId, async () => { if (remove) await deleteFollow(userId, targetType, targetId); else await saveFollow({ userId, targetType, targetId, createdAt: new Date().toISOString() }); }); return "ok"; }); }
