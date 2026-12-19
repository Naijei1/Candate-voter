import type { ChatAnswer, ChatSource } from "./types";
import { askedChamber, chamberFromRaceId, type AskedChamber } from "./entities";
import { MAX_CHAT_MESSAGE as MAX_MESSAGE, type ChatContextInput } from "./ui";


export function applyPagePrefix(prefix: string | undefined, message: string): string {
  const note = prefix?.trim() ?? "";
  if (!note.startsWith("Page context:")) return message.trim();
  return fitMessage(note, message.trim());
}

function fitMessage(prefix: string | null, text: string): string {
  const question = text.slice(0, MAX_MESSAGE);
  if (!prefix) return question;
  const glue = "\n\n";
  const combined = `${prefix}${glue}${question}`;
  if (combined.length <= MAX_MESSAGE) return combined;
  const room = MAX_MESSAGE - glue.length - question.length;
  if (room < 24) return question;
  return `${prefix.slice(0, room)}${glue}${question}`;
}

const RACE_ID_IN_TEXT = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/g;

export type AskHistoryScope = "senate" | "house" | "president" | "mixed" | "open";

export function askHistoryScope(context: ChatContextInput): AskHistoryScope {
  const ids = [context.raceId, ...raceIdsIn(context.messagePrefix ?? "")];
  const chambers = new Set(ids.map(chamberFromRaceId).filter(Boolean));
  return chambers.size > 1 ? "mixed" : chambers.values().next().value ?? "open";
}

export function askHistoryKey(context: ChatContextInput): string {
  return [context.cycle ?? "", context.state ?? "", context.raceId ?? "", context.candidateId ?? "", askHistoryScope(context)].join("|");
}

export function scopeFromHistoryKey(key: string): AskHistoryScope {
  const scope = key.split("|").at(-1);
  if (
    scope === "senate" || scope === "house" || scope === "president" || scope === "mixed" || scope === "open"
  ) { return scope; }
  return "open";
}

export function shouldDropHistoryForSend(historyScope: AskHistoryScope | null, message: string, context: ChatContextInput): boolean {
  const scoped = narrowAskContext(message, context);
  if (askHistoryScope(scoped) !== "senate") return false;
  if (historyScope === "senate") return false;
  return historyScope === "mixed" || askHistoryScope(context) === "mixed";
}
const HOUSE_RACE_ID = /\b((?:19|20)\d{2}-house-[A-Z]{2}-\d{2})\b/;

export function narrowAskContext(message: string, context: ChatContextInput): ChatContextInput {
  const asked = askedChamber(message);
  if (!asked) return context;
  const listed = raceIdsIn(context.messagePrefix ?? "");
  const raceId = pickScopedRaceId(asked, context.raceId, listed);
  const prefix = rewritePanelPrefix(context.messagePrefix, asked, raceId, listed);
  const sameRace = Boolean(context.raceId) && chamberFromRaceId(context.raceId) === asked;
  return {
    cycle: context.cycle,
    ...(context.state ? { state: context.state } : {}),
    ...(context.zip ? { zip: context.zip } : {}),
    ...(context.label ? { label: context.label } : {}),
    ...(raceId ? { raceId } : {}),
    ...(context.candidateId && sameRace ? { candidateId: context.candidateId } : {}),
    ...(prefix ? { messagePrefix: prefix } : {}),
  };
}

export function limitAnswerToRaceScope(
  answer: ChatAnswer,
  request: { message: string; raceId?: string },
): ChatAnswer {
  const asked = askedChamber(request.message);
  const page = chamberFromRaceId(request.raceId);
  const listed = raceIdsIn(request.message);
  const statePanel = /Stored (?:Senate and House|Senate|House|presidential) race ids:/.test(request.message);
  const truncated = /\(\+\d+ more\)/.test(request.message);
  const senateOnly = asked === "senate" || (page === "senate" && asked !== "house" && !statePanel);
  const oneHouse = page === "house" && asked !== "senate" && Boolean(request.raceId) && (asked === "house" || !statePanel);
  const listedHouse = listed.filter((id) => chamberFromRaceId(id) === "house");
  const completePanel = statePanel && !truncated && listedHouse.length > 0 && !senateOnly && !oneHouse;
  if (!senateOnly && !oneHouse && !completePanel) return answer;

  const keep = new Set(senateOnly ? [] : listedHouse);
  if (!senateOnly && oneHouse && request.raceId) keep.add(request.raceId);
  const keepDistrict = new Set([...keep].map(id => Number(id.slice(-2))));
  const markdown = stripHouseDistricts(answer.answer_markdown, keep, keepDistrict);
  return {
    ...answer,
    answer_markdown: markdown.trim()
      ? markdown
      : senateOnly ? "No Senate filing found for that race." : "No House filing found for that district.",
    sources: answer.sources.filter((source) => sourceKept(source, keep, keepDistrict, senateOnly)),
  };
}

function pickScopedRaceId(chamber: AskedChamber, current: string | undefined, listed: readonly string[]): string | undefined {
  if (current && chamberFromRaceId(current) === chamber) return current;
  const matches = listed.filter((id) => chamberFromRaceId(id) === chamber);
  if (chamber === "house") return matches.length === 1 ? matches[0] : undefined;
  return matches[0];
}

function rewritePanelPrefix(
  prefix: string | undefined,
  chamber: AskedChamber,
  raceId: string | undefined,
  listed: readonly string[],
): string | undefined {
  if (!prefix?.startsWith("Page context:")) return prefix;
  const ids = chamber === "house" && raceId ? [raceId] : [...new Set(listed.filter((id) => chamberFromRaceId(id) === chamber))];
  if (raceId && chamberFromRaceId(raceId) === chamber && !ids.includes(raceId)) ids.unshift(raceId);
  const label = chamber === "senate" ? "Senate" : chamber === "house" ? "House" : "presidential";
  const list = ids.length === 0 ? "none" : ids.join(", ");
  return prefix.replace(/Stored Senate and House race ids:[^.]*\./, `Stored ${label} race ids: ${list}.`);
}

function raceIdsIn(text: string): string[] { return text.match(RACE_ID_IN_TEXT) ?? []; }

function stripHouseDistricts(markdown: string, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>): string {
  const lines = markdown.split("\n").filter((line) => {
    const race = HOUSE_RACE_ID.exec(line);
    if (race?.[1] && !keep.has(race[1])) return false;
    const district = /\bDistrict\s+(\d+)\b/.exec(line);
    if (district?.[1] && /^\s*[-*]/.test(line) && !keepDistrict.has(Number(district[1]))) return false;
    if (keep.size === 0 && /^\s*[-*]/.test(line) && /\bat-large\b/i.test(line)) return false;
    if (keep.size === 0 && /^No House filing found\.?$/.test(line.trim())) return false;
    return true;
  });
  const compacted = lines.filter((line, index, all) => {
    if (!isHouseHeadingLine(line)) return true;
    if (keep.size === 0) return false;
    const next = all.slice(index + 1).find((item) => item.trim().length > 0);
    return Boolean(next && !isHouseHeadingLine(next));
  });
  return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function isHouseHeadingLine(line: string): boolean {
  const text = line.trim();
  return /^\**\s*U\.S\. House\**\s*$/i.test(text) || /^House:\s*$/i.test(text);
}

function sourceKept(source: ChatSource, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>, senateOnly: boolean): boolean {
  const blob = `${source.url} ${source.title}`;
  const race = HOUSE_RACE_ID.exec(blob);
  if (race?.[1]) return keep.has(race[1]);
  const district = /\bDistrict\s+(\d+)\b/.exec(source.title);
  if (district?.[1] && /house/i.test(source.title)) return keepDistrict.has(Number(district[1]));
  if (senateOnly && /U\.S\. House/i.test(source.title)) return false;
  return true;
}
