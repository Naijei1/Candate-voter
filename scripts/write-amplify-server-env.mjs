import { existsSync, readFileSync, writeFileSync } from "node:fs";
import keys from "../data/amplify-server-keys.json" with { type: "json" };
const publicKey = key => key.startsWith("NEXT_PUBLIC_");
export function quoteEnvValue(value) {
  return /^[A-Za-z0-9._~:/+=-]+$/.test(value) ? value : '"' + value.replace(/[\\"$]/g, '\\$&') + '"';
}
export function amplifyServerEnvLines(source) {
  const allowed = [...keys, ...Object.keys(source).filter(publicKey).sort()];
  return allowed.filter(key => source[key] != null && source[key] !== "").map(key => {
    if (/[\r\n\0]/.test(source[key])) throw new Error(`${key} must be a single-line value`);
    return `${key}=${quoteEnvValue(source[key])}`;
  });
}
export function mergeEnvFile(existing, updates) {
  const keep = key => key !== "FEC_API_KEY" && !publicKey(key) && !keys.includes(key);
  const kept = existing.split("\n").filter(line => line && keep(line.split("=", 1)[0]));
  return [...kept, ...updates].map(line => line + "\n").join("");
}
if (process.argv[1]?.endsWith("write-amplify-server-env.mjs")) {
  const file = ".env.production";
  const existing = existsSync(file) ? readFileSync(file, "utf8") : "";
  const next = mergeEnvFile(existing, amplifyServerEnvLines(process.env));
  if (next !== existing) writeFileSync(file, next);
}
