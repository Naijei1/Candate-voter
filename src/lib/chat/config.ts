/**
 * Amazon Nova Micro is the default: the cheapest Bedrock model that passed the
 * live Converse tool-calling and Guardrail checks. Nova and Claude are called
 * through US cross-region inference profiles, which stay in US regions.
 */
export const DEFAULT_NOVA_MICRO_MODEL_ID = "us.amazon.nova-micro-v1:0";

/** `CANDATE_CHAT_MODEL=nova-lite`. */
export const DEFAULT_NOVA_LITE_MODEL_ID = "us.amazon.nova-lite-v1:0";

/**
 * `CANDATE_CHAT_MODEL=haiku`. The foundation-model id
 * `anthropic.claude-haiku-5-5` is not on-demand; use the profile.
 */
export const DEFAULT_HAIKU_MODEL_ID = "us.anthropic.claude-haiku-5-5";

/** `CANDATE_CHAT_MODEL=sonnet`. Same profile rule as Haiku. */
export const DEFAULT_SONNET_MODEL_ID = "us.anthropic.claude-sonnet-5-5";

/** Output cap for every Converse call. Nova and Claude both accept it. */
export const CHAT_MAX_TOKENS = 1024;

export const CHAT_PROMPT_VERSION = "2026-12-02.1";

/**
 * Wall clock for one Ask request after the process is up, including Bedrock
 * calls and tool reads. Default 20s. The browser aborts at 25s
 * (`CHAT_TIMEOUT_MS` in `browser.ts`). A cold process shortens this budget
 * by time already spent booting so the handler can still return 503
 * `code: "timeout"` before that abort. Bedrock SDK retries are off
 * adaptive and capped at `BEDROCK_MAX_ATTEMPTS` (default 2); the budget's abort
 * signal still ends the call. Override with `CANDATE_CHAT_BUDGET_MS` (3000–25000).
 * Tool rounds are capped at 3 in the Converse loop.
 */
export const DEFAULT_CHAT_BUDGET_MS = 20_000;

/** Ask panel abort. Kept here so the server budget can see it. Do not raise it. */
export const ASK_CLIENT_ABORT_MS = 25_000;

const COLD_RESPONSE_SLACK_MS = 2_000;
const COLD_BUDGET_FLOOR_MS = 800;

/**
 * Budget for one Ask call.
 * The first call on a process that just booted has already used part of the
 * browser's 25s. Later calls, and a process that has been up longer than
 * that abort, use `configured` (the client's clock started with the request).
 */
export function coldAskBudgetMs(input: {
  configured: number;
  bootedAt: number;
  now: number;
  firstRequest: boolean;
}): number {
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

/**
 * Explicit viewpoint-alignment answers. Unset means on. Set to `false`,
 * `0`, or `no` to soft-refuse those asks the same way as voting advice.
 * Alignment still cannot invent positions: the stored rows are Form 2
 * filings, and the handler says so when no vote or statement fields exist.
 */
export function alignmentEnabled(
  env: Record<string, string | undefined>,
): boolean {
  const value = env.CANDATE_CHAT_ALIGNMENT?.trim().toLowerCase();
  if (value == null || value === "") return true;
  return value === "1" || value === "true" || value === "yes";
}

/**
 * `CANDATE_CHAT_MODEL` picks the model: unset or `nova-micro` (default),
 * `nova-lite`, `haiku`, or `sonnet`. Each has an id override:
 * `BEDROCK_MODEL_ID` (default model), `BEDROCK_NOVA_LITE_MODEL_ID`,
 * `BEDROCK_HAIKU_MODEL_ID` and `BEDROCK_SONNET_MODEL_ID`.
 */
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

export type GuardrailSettings = {
  guardrailIdentifier: string;
  guardrailVersion: string;
  trace: "disabled";
};

/**
 * Bedrock Guardrail for every Converse call, from `BEDROCK_GUARDRAIL_ID` and
 * `BEDROCK_GUARDRAIL_VERSION`. Both must be set; a version is a number or
 * `DRAFT`. Anything else turns the guardrail off rather than sending a bad id.
 */
export function guardrailSettings(env: Record<string, string | undefined>): GuardrailSettings | null {
  const id = env.BEDROCK_GUARDRAIL_ID?.trim() ?? "";
  const version = env.BEDROCK_GUARDRAIL_VERSION?.trim() ?? "";
  if (!id || !version) return null;
  const validId = /^[a-z0-9]{1,64}$/i.test(id) || /^arn:aws(?:-[a-z]+)*:bedrock:[a-z0-9-]+:\d{12}:guardrail\/[a-z0-9]+$/i.test(id);
  if (!validId || !/^(?:[1-9]\d{0,7}|DRAFT)$/.test(version)) return null;
  return { guardrailIdentifier: id, guardrailVersion: version, trace: "disabled" };
}

/**
 * Guardrail version that is the main guardrail without the Partisan-Voting-Endorsement
 * topic (`BEDROCK_GUARDRAIL_NO_PARTISAN_VERSION`). Used only for allowlisted factual
 * party-affiliation questions. Unset or invalid means those questions keep the main version.
 */
export function noPartisanGuardrailVersion(env: Record<string, string | undefined>): string | null {
  const version = env.BEDROCK_GUARDRAIL_NO_PARTISAN_VERSION?.trim() ?? "";
  return /^[1-9]\d{0,7}$/.test(version) ? version : null;
}

/** SDK attempts per Converse call, 1–3. Default 2 with adaptive retry. */
export function bedrockMaxAttempts(env: Record<string, string | undefined>): number {
  return boundedInt(env.BEDROCK_MAX_ATTEMPTS, 2, 1, 3);
}

export function chatBudgetMs(env: Record<string, string | undefined>): number {
  return boundedInt(env.CANDATE_CHAT_BUDGET_MS, DEFAULT_CHAT_BUDGET_MS, 3_000, 25_000);
}

export function rateLimitSettings(env: Record<string, string | undefined>): {
  limit: number;
  windowMs: number;
} {
  return {
    limit: boundedInt(env.CANDATE_CHAT_RATE_LIMIT, DEFAULT_RATE_LIMIT, 1, 1000),
    windowMs:
      boundedInt(
        env.CANDATE_CHAT_RATE_WINDOW_SECONDS,
        DEFAULT_RATE_WINDOW_SECONDS,
        1,
        3600,
      ) * 1000,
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
