
export const DEFAULT_NOVA_MICRO_MODEL_ID = "us.amazon.nova-micro-v1:0";

const DEFAULT_NOVA_LITE_MODEL_ID = "us.amazon.nova-lite-v1:0";

export const DEFAULT_HAIKU_MODEL_ID = "us.anthropic.claude-haiku-4-5-20251001-v1:0";

export const DEFAULT_SONNET_MODEL_ID = "us.anthropic.claude-sonnet-5-5";

export const CHAT_MAX_TOKENS = 2048;

export const CHAT_PROMPT_VERSION = "2026-12-18.1";

const DEFAULT_CHAT_BUDGET_MS = 20_000;

export const ASK_CLIENT_ABORT_MS = 25_000;

const COLD_RESPONSE_SLACK_MS = 2_000;
const COLD_BUDGET_FLOOR_MS = 800;

export function coldAskBudgetMs(input: { configured: number; bootedAt: number; now: number; firstRequest: boolean; }): number {
  if (!input.firstRequest) return input.configured;
  const elapsed = Math.max(0, input.now - input.bootedAt);
  if (elapsed >= ASK_CLIENT_ABORT_MS) return input.configured;
  const room = ASK_CLIENT_ABORT_MS - elapsed - COLD_RESPONSE_SLACK_MS;
  if (room >= input.configured) return input.configured;
  return Math.max(COLD_BUDGET_FLOOR_MS, Math.min(input.configured, room));
}

const DEFAULT_RATE_LIMIT = 20;
const DEFAULT_RATE_WINDOW_SECONDS = 60;

export function chatEnabled(
  env: Record<string, string | undefined>,
): boolean {
  const value = env.CANDATE_CHAT_ENABLED?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function alignmentEnabled(
  env: Record<string, string | undefined>,
): boolean {
  const value = env.CANDATE_CHAT_ALIGNMENT?.trim().toLowerCase();
  if (value == null || value === "") return true;
  return value === "1" || value === "true" || value === "yes";
}

export function chatModelId(env: Record<string, string | undefined>): string {
  const choice = env.CANDATE_CHAT_MODEL?.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (choice === "sonnet") return env.BEDROCK_SONNET_MODEL_ID?.trim() || DEFAULT_SONNET_MODEL_ID;
  if (choice === "haiku") return env.BEDROCK_HAIKU_MODEL_ID?.trim() || DEFAULT_HAIKU_MODEL_ID;
  if (choice === "nova-lite" || choice === "lite") return env.BEDROCK_NOVA_LITE_MODEL_ID?.trim() || DEFAULT_NOVA_LITE_MODEL_ID;
  return env.BEDROCK_MODEL_ID?.trim() || DEFAULT_NOVA_MICRO_MODEL_ID;
}

export function isNovaModel(modelId: string): boolean {
  return /(?:^|[.:/])amazon\.nova-/i.test(modelId);
}

export type GuardrailSettings = { guardrailIdentifier: string; guardrailVersion: string; trace: "disabled"; };

export function guardrailSettings(env: Record<string, string | undefined>): GuardrailSettings | null {
  const id = env.BEDROCK_GUARDRAIL_ID?.trim() ?? "";
  const version = env.BEDROCK_GUARDRAIL_VERSION?.trim() ?? "";
  if (!id || !version) return null;
  const validId = /^[a-z0-9]{1,64}$/i.test(id) || /^arn:aws(?:-[a-z]+)*:bedrock:[a-z0-9-]+:\d{12}:guardrail\/[a-z0-9]+$/i.test(id);
  if (!validId || !/^(?:[1-9]\d{0,7}|DRAFT)$/.test(version)) return null;
  return { guardrailIdentifier: id, guardrailVersion: version, trace: "disabled" };
}

export function noPartisanGuardrailVersion(env: Record<string, string | undefined>): string | null {
  const version = env.BEDROCK_GUARDRAIL_NO_PARTISAN_VERSION?.trim() ?? "";
  return /^[1-9]\d{0,7}$/.test(version) ? version : null;
}

export function bedrockMaxAttempts(env: Record<string, string | undefined>): number {
  return boundedInt(env.BEDROCK_MAX_ATTEMPTS, 2, 1, 3);
}

export function chatBudgetMs(env: Record<string, string | undefined>): number {
  return boundedInt(env.CANDATE_CHAT_BUDGET_MS, DEFAULT_CHAT_BUDGET_MS, 3_000, 25_000);
}

export function rateLimitSettings(env: Record<string, string | undefined>): { limit: number; windowMs: number; } {
  return {
    limit: boundedInt(env.CANDATE_CHAT_RATE_LIMIT, DEFAULT_RATE_LIMIT, 1, 1000),
    windowMs:
      boundedInt(env.CANDATE_CHAT_RATE_WINDOW_SECONDS, DEFAULT_RATE_WINDOW_SECONDS, 1, 3600) * 1000,
  };
}

function boundedInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value == null || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value.trim())) return fallback;
  const parsed = Number(value.trim());
  if (parsed < min || parsed > max) return fallback;
  return parsed;
}

export function isAnthropicModel(modelId: string) {
  return /anthropic\.claude-/i.test(modelId);
}

export function stripThinking(text: string): string {
  return text .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking\s*>/gi, "") .replace(/<thinking\b[^>]*>[\s\S]*$/i, "")
    .replace(/<\/thinking\s*>/gi, "")
    .replace(/<\/?response\s*>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
