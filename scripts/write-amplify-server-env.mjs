import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { argv, env } from "node:process";

export const AMPLIFY_SERVER_ENV_KEYS = Object.freeze([
  "CANDATE_TABLE_NAME", "CANDATE_API_KEY", "CANDATE_CYCLES", "AWS_REGION",
  "CANDATE_CHAT_ENABLED", "CANDATE_CHAT_ALIGNMENT", "CANDATE_CHAT_MODEL", "CANDATE_CHAT_RATE_LIMIT",
  "CANDATE_CHAT_RATE_WINDOW_SECONDS", "BEDROCK_MODEL_ID", "BEDROCK_SONNET_MODEL_ID", "BEDROCK_NOVA_LITE_MODEL_ID",
  "BEDROCK_HAIKU_MODEL_ID", "BEDROCK_GUARDRAIL_ID", "BEDROCK_GUARDRAIL_VERSION", "BEDROCK_GUARDRAIL_NO_PARTISAN_VERSION",
  "BEDROCK_MAX_ATTEMPTS", "CANDATE_STATES", "CANDATE_USERS_TABLE", "THEVOTE_ALERTS_TOPIC_ARN",
  "THEVOTE_ALERTS_SECRET", "COGNITO_USER_POOL_ID", "COGNITO_CLIENT_ID", "COGNITO_DOMAIN",
  "COGNITO_GOOGLE", "CANDATE_AI_DAILY_CAP", "CANDATE_MEDIA_BUCKET", "X_BEARER_TOKEN",
]);

export const AMPLIFY_SERVER_ENV_PREFIX = "NEXT_PUBLIC_";

const UNQUOTED = /^[A-Za-z0-9._~:/+=-]+$/;

export function quoteEnvValue(value) {
  if (UNQUOTED.test(value)) return value;
  return '"' + value.replace(/[\\"$]/g, '\\$&') + '"';
}

const publicKey = key => key.startsWith(AMPLIFY_SERVER_ENV_PREFIX);
export function amplifyServerEnvLines(source) {
  const keys = [...AMPLIFY_SERVER_ENV_KEYS, ...Object.keys(source).filter(publicKey).sort()];
  return keys.filter(key => source[key] != null && source[key] !== "").map(key => {
    if (/[\r\n\0]/.test(source[key])) throw new Error(`${key} must be a single-line value`);
    return `${key}=${quoteEnvValue(source[key])}`;
  });
}

export function mergeEnvFile(existing, updates) {
  const kept = existing.split("\n").filter(line => {
    const key = line.split("=", 1)[0];
    return line && key !== "FEC_API_KEY" && !publicKey(key) && !AMPLIFY_SERVER_ENV_KEYS.includes(key);
  });
  return [...kept, ...updates].map(line => line + "\n").join("");
}

export function writeAmplifyServerEnvFile({ filePath, env: source }) {
  const updates = amplifyServerEnvLines(source);
  const existing = existsSync(filePath) ? readFileSync(filePath, "utf8") : "";
  const next = mergeEnvFile(existing, updates);
  if (next !== existing) writeFileSync(filePath, next);
  return next;
}

if (argv[1]?.endsWith("write-amplify-server-env.mjs")) {
  try { writeAmplifyServerEnvFile({ filePath: ".env.production", env }); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
