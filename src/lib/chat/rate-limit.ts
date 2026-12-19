import { isIP } from "node:net";
type RateLimitDecision = | { ok: true }
  | { ok: false; retryAfterSeconds: number };
export type RateLimiter = { take(key: string, nowMs: number): RateLimitDecision | Promise<RateLimitDecision>; };

export function createRateLimiter(config: { limit: number; windowMs: number; }): { take(key: string, nowMs: number): RateLimitDecision } {
  const hits = new Map<string, number[]>(); return {
    take(key, nowMs) { const windowStart = nowMs - config.windowMs;
      const recent = (hits.get(key) ?? []).filter((stamp) => stamp > windowStart);
      if (recent.length >= config.limit) {
        const oldest = recent[0] ?? nowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + config.windowMs - nowMs) / 1000));
        hits.set(key, recent);
        return { ok: false, retryAfterSeconds }; }
      recent.push(nowMs); hits.set(key, recent);
      if (hits.size > 5000) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey); }
      return { ok: true }; }, }; }

export function trustedClientAddress(request: Request): string {
  const hops = (request.headers.get("x-forwarded-for") ?? "").split(",");
  const candidate = (hops.at(-2) ?? hops[0]).trim();
  return isIP(candidate) ? candidate : "unknown"; }
const DEFAULT_RATE_LIMIT = 20;
const DEFAULT_RATE_WINDOW_SECONDS = 60;

export function rateLimitSettings(env: Record<string, string | undefined>): { limit: number; windowMs: number; } {
  return {
    limit: boundedInt(env.CANDATE_CHAT_RATE_LIMIT, DEFAULT_RATE_LIMIT, 1, 1000), windowMs:
      boundedInt(env.CANDATE_CHAT_RATE_WINDOW_SECONDS, DEFAULT_RATE_WINDOW_SECONDS, 1, 3600) * 1000, }; }

export function boundedInt( value: string | undefined,
  fallback: number, min: number, max: number, ): number {
  if (value == null || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value.trim())) return fallback;
  const parsed = Number(value.trim());
  if (parsed < min || parsed > max) return fallback; return parsed; }
