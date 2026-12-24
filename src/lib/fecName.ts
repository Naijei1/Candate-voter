import modelRules from "../../data/model-rules.json";

const PARTICLES = new Set(modelRules.PARTICLES);
const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "dr", "hon", "sen", "rep", "gov"]);
const SUFFIX: Record<string, string> = { jr: "Jr.", sr: "Sr.", ii: "II", iii: "III", iv: "IV", v: "V" };

function letters(value: string): string {
  return value.replace(/[^A-Za-z]/g, "").toLowerCase();
}

function titlePart(part: string): string {
  if (!part) return part;
  const lower = part.toLowerCase();
  if (/^mc[a-z]/.test(lower) && lower.length > 3) return `Mc${lower.charAt(2).toUpperCase()}${lower.slice(3)}`;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function titleWord(word: string, particle: boolean): string {
  const nick = /^(['"“‘])(.+)(['"”’])$/.exec(word);
  if (nick) return `${nick[1]}${titleWord(nick[2], false)}${nick[3]}`;
  if (particle && PARTICLES.has(letters(word))) return word.toLowerCase();
  if (word.includes("-")) return word.split("-").map((part) => titleWord(part, false)).join("-");
  if (word.includes("'")) return word.split("'").map((part) => titlePart(part)).join("'");
  return titlePart(word);
}

function titlePhrase(text: string, lastName: boolean): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.map((word, index) => titleWord(word, lastName && index > 0)).join(" ");
}

function takeSuffix(tokens: string[]): { rest: string[]; suffix: string | null } {
  if (!tokens.length) return { rest: tokens, suffix: null };
  const last = letters(tokens[tokens.length - 1]);
  const suffix = SUFFIX[last] ?? null;
  return suffix ? { rest: tokens.slice(0, -1), suffix } : { rest: tokens, suffix: null };
}

export function fecName(raw: string): string {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return text;
  const comma = text.indexOf(",");
  if (comma < 0) return titlePhrase(text, false);
  const last = text.slice(0, comma).trim();
  let given = text.slice(comma + 1).trim();
  const quoted = /['"“‘]([^'"”’]+)['"”’]/.exec(given);
  const nickname = quoted?.[1]?.trim() ?? null;
  if (quoted) given = `${given.slice(0, quoted.index)} ${given.slice(quoted.index + quoted[0].length)}`.replace(/\s+/g, " ").trim();
  let tokens = given.split(/\s+/).filter(Boolean).filter((token) => !HONORIFICS.has(letters(token)));
  const taken = takeSuffix(tokens);
  tokens = taken.rest;
  const first = titlePhrase(tokens.join(" "), false);
  const family = titlePhrase(last, true);
  const nick = nickname ? ` '${titlePhrase(nickname, false)}'` : "";
  const suffix = taken.suffix ? ` ${taken.suffix}` : "";
  return `${first}${nick} ${family}${suffix}`.replace(/\s+/g, " ").trim();
}
