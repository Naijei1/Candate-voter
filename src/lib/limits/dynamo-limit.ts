import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { usersTableName } from "../users/index";
import { isIP } from "node:net";
const DAY_MS = 86_400_000; const COUNTER_TIMEOUT_MS = 1_500; export const DAILY_LIMIT_MESSAGE = "Ask is busy today. Try again tomorrow."; type CounterClient = { send(command: UpdateCommand, options: { abortSignal: AbortSignal }): Promise<{ Attributes?: Record<string, unknown> }>; };
let client: CounterClient | undefined;

function createCounterLimiter({ scope, limit, windowMs, failOpen }: { scope: string; limit: number; windowMs: number; failOpen: boolean; }, env: Record<string, string | undefined> = process.env,
  dynamo: CounterClient = (client ??= DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1" })))): RateLimiter { const table = usersTableName(env); return { async take(key, nowMs) { const start = Math.floor(nowMs / windowMs) * windowMs; const end = start + windowMs;
      const retryAfterSeconds = Math.ceil((end - nowMs) / 1000); const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; try { const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error("Counter write timed out")); }, COUNTER_TIMEOUT_MS); });
        const write = dynamo.send(new UpdateCommand({ TableName: table, Key: { pk: key ? `LIMIT#${scope}#${key}` : `LIMIT#${scope}`, sk: !key && windowMs === DAY_MS ? new Date(start).toISOString().slice(0, 10) : String(start) },
          UpdateExpression: "SET #ttl = if_not_exists(#ttl, :exp) ADD hits :one", ExpressionAttributeNames: { "#ttl": "ttl" }, ExpressionAttributeValues: { ":exp": Math.ceil(end / 1000), ":one": 1 }, ReturnValues: "UPDATED_NEW", }), { abortSignal: controller.signal }); void write.catch(() => {});
        const { Attributes } = await Promise.race([write, timeout]); const hits = Attributes?.hits; if (typeof hits !== "number") throw new Error("Missing counter value"); return hits <= limit ? { ok: true } : { ok: false, retryAfterSeconds };
      } catch { console.warn(`Counter unavailable: ${scope}`); return failOpen ? { ok: true } : { ok: false, retryAfterSeconds }; } finally { clearTimeout(timer); } } }; }

export function createAiLimits(env: Record<string, string | undefined> = process.env, dynamo?: CounterClient): { perIp: RateLimiter; daily: RateLimiter } { const configuredCap = Number(env.CANDATE_AI_DAILY_CAP); const dailyCap = Number.isSafeInteger(configuredCap) && configuredCap > 0 ? configuredCap : 2000;
  const { limit, windowMs } = rateLimitSettings(env); const daily = createCounterLimiter({ scope: "ai#daily", limit: dailyCap, windowMs: DAY_MS, failOpen: false }, env, dynamo); return { perIp: createCounterLimiter({ scope: "ip", limit, windowMs, failOpen: true }, env, dynamo), daily: { take: (_key, nowMs) => daily.take("", nowMs) } }; }
export function createCorrectionLimits(env = process.env, dynamo?: CounterClient) { return { perIp: createCounterLimiter({ scope: "corrections#ip", limit: 5, windowMs: 3_600_000, failOpen: true }, env, dynamo), daily: createCounterLimiter({ scope: "corrections#daily", limit: 200, windowMs: DAY_MS, failOpen: false }, env, dynamo) }; }
type RateLimitDecision = | { ok: true } | { ok: false; retryAfterSeconds: number }; export type RateLimiter = { take(key: string, nowMs: number): RateLimitDecision | Promise<RateLimitDecision>; };

export function createRateLimiter(config: { limit: number; windowMs: number; }): { take(key: string, nowMs: number): RateLimitDecision } { const hits = new Map<string, number[]>(); return { take(key, nowMs) { const windowStart = nowMs - config.windowMs; const recent = (hits.get(key) ?? []).filter((stamp) => stamp > windowStart);
      if (recent.length >= config.limit) { const oldest = recent[0] ?? nowMs; const retryAfterSeconds = Math.max(1, Math.ceil((oldest + config.windowMs - nowMs) / 1000)); hits.set(key, recent); return { ok: false, retryAfterSeconds }; } recent.push(nowMs); hits.set(key, recent); if (hits.size > 5000) { const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey); } return { ok: true }; }, }; }
export function trustedClientAddress(request: Request): string { const hops = (request.headers.get("x-forwarded-for") ?? "").split(","); const candidate = (hops.at(-2) ?? hops[0]).trim(); return isIP(candidate) ? candidate : "unknown"; }
const DEFAULT_RATE_LIMIT = 20; const DEFAULT_RATE_WINDOW_SECONDS = 60;
function rateLimitSettings(env: Record<string, string | undefined>): { limit: number; windowMs: number; } { return { limit: boundedInt(env.CANDATE_CHAT_RATE_LIMIT, DEFAULT_RATE_LIMIT, 1, 1000), windowMs: boundedInt(env.CANDATE_CHAT_RATE_WINDOW_SECONDS, DEFAULT_RATE_WINDOW_SECONDS, 1, 3600) * 1000, }; }
export function boundedInt( value: string | undefined, fallback: number, min: number, max: number, ): number { if (value == null || value.trim() === "") return fallback; if (!/^\d+$/.test(value.trim())) return fallback; const parsed = Number(value.trim()); if (parsed < min || parsed > max) return fallback; return parsed; }
