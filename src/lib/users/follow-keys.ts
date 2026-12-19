import { withBasePath } from "../base-path";
export type FollowType = "race" | "candidate" | "jurisdiction" | "measure" | "issue"; export type Follow = { userId: string; targetType: FollowType; targetId: string; createdAt: string; }; export const FOLLOW_LIMIT = 100;
export const FOLLOW_LIMIT_MESSAGE = `You can follow up to ${FOLLOW_LIMIT} races and candidates.`;
export function isAlertFollow(type: FollowType): boolean { return type === "race" || type === "candidate"; }
export function followSortKey(type: FollowType, id: string): string { return `FOLLOW#${type}#${id}`; }
export function userPartition(userId: string): string { return `USER#${userId}`; }
export function parseFollowType(value: unknown): FollowType | null { if (value === "race" || value === "candidate" || value === "jurisdiction" || value === "measure" || value === "issue") { return value; } return null; }
export function parseFollowId(value: unknown): string | null { if (typeof value !== "string") return null; const text = value.trim(); if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/.test(text)) return null; return text; }
export type Target = Pick<Follow, "targetType" | "targetId">;

export function followTarget(key: string, type?: FollowType): Target { const state = /^state-([A-Za-z]{2})$/i.exec(key); const bareState = type === "jurisdiction" ? /^([A-Za-z]{2})$/.exec(key) : null;
  const race = /^\d{4}-(senate|house)-[A-Za-z]{2}(-\d{2})?$/i.test(key); const targetType = parseFollowType(type) ?? (state ? "jurisdiction" : race ? "race" : "candidate");
  const targetId = targetType === "jurisdiction" ? (state?.[1] ?? bareState?.[1] ?? key).toUpperCase() : key; return { targetType, targetId }; }
export function deviceKey({ targetType, targetId }: Target) { return targetType === "jurisdiction" ? `state-${targetId.toUpperCase()}` : targetId; }
export function matches(target: Target) { return (item: Target) => item.targetType === target.targetType && item.targetId === target.targetId; }
const endpoint = withBasePath("/api/v1/me/follows");

export async function writeFollow({ targetType, targetId }: Target, on: boolean) { try {
    const response = await fetch(endpoint, { method: on ? "PUT" : "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType, targetId }) }); if (response.ok) return null;
    if (response.status === 409) return FOLLOW_LIMIT_MESSAGE; } catch { } return "Could not update your watchlist. Please try again."; }

export async function loadFollows(device: () => Target[], signal: AbortSignal, onMerged?: (item: Target) => void) { const response = await fetch(endpoint, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Watchlist unavailable"); const { follows } = await response.json() as { follows: Target[] }; let error: string | null = null; for (const item of device()) { if (signal.aborted) break;
    if (!parseFollowId(item.targetId) || follows.some(matches(item))) { onMerged?.(item); continue; } const failure = await writeFollow(item, true); if (!failure) { follows.push(item); onMerged?.(item); } else { error = failure; break; } }
  return { follows, error }; }
