import { isStateCode, stateConfig } from "../states";
import { parseCycle } from "../data/cycles";
import { isPostalState, stateOptions, stateName } from "../data/states";
import { clarifyRaceMarkdown, askIntro } from "./state-copy";
import { type ChatRequest, type ChatAnswer, type ChatSource } from "./types";
import { expectedRaceById } from "../data/expected-races";
import { stateRaces } from "../landing";
import { type Race } from "../types";
import { type ChatContextInput } from "./ui";

const RACE_ID = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/;

const BALLOT_ROSTER = /\b(?:who can (?:i|we) vote for|who(?:'s|’s| is)\s+on (?:my|our|the) ballot|what (?:am i|are we) voting for)\b/i;

const VAGUE_RUNNING: readonly RegExp[] = [
  /\bwho(?:'s|’s|s| is| are)\s+running\b/i,
  BALLOT_ROSTER,
  /\bwho are the candidates\b/i,
  /\bwhich candidates\b/i,
  /\bcandidates?\s+(?:are\s+)?running\b/i,
  /\bwho(?:'s|’s| is)\s+in the race\b/i,
  /\bwho(?:'s| has| have)?\s*filed\b/i,
  /\bwho is running\b/i,
];

const namedStates = stateOptions().filter(s => isStateCode(s.postal)) .sort((a, b) => b.name.length - a.name.length)
  .map(s => ({ postal: s.postal, pattern: new RegExp(`\\b${s.name}\\b`, "i") }));

export function stateMentionedIn(message: string): string | null {
  return namedStates.find(s => s.pattern.test(message))?.postal ??
    message.match(/\b[A-Z]{2}\b/g)?.find(isStateCode) ?? null;
}

export function cycleMentionedIn(message: string): number | null {
  const match = /\b(?:19|20)\d{2}\b/.exec(message);
  if (!match) return null;
  return parseCycle(match[0]);
}

export function stateFromRaceId(raceId: string | null | undefined): string | null {
  if (!raceId) return null;
  const senate = /^(?:19|20)\d{2}-senate-([A-Z]{2})$/.exec(raceId);
  if (senate?.[1] && isPostalState(senate[1])) return senate[1];
  const house = /^(?:19|20)\d{2}-house-([A-Z]{2})-\d{2}$/.exec(raceId);
  if (house?.[1] && isPostalState(house[1])) return house[1];
  return null;
}

export function visitorQuestion(message: string): string {
  if (!message.startsWith("Page context:")) return message;
  const split = message.indexOf("\n\n");
  if (split < 0) return message;
  return message.slice(split + 2);
}

type AskedChamber = "senate" | "house" | "president";

export function askedChamber(message: string): AskedChamber | null {
  const question = visitorQuestion(message);
  const senate = /\bsenate\b/i.test(question);
  const house = /\bhouse\b/i.test(question);
  const president = /\bpresidents?\b/i.test(question);
  const count = Number(senate) + Number(house) + Number(president);
  if (count !== 1) return null;
  if (senate) return "senate";
  if (house) return "house";
  return "president";
}

export function chamberFromRaceId(raceId: string | null | undefined): AskedChamber | null {
  if (!raceId) return null;
  if (/^(?:19|20)\d{2}-senate-[A-Z]{2}$/.test(raceId)) return "senate";
  if (/^(?:19|20)\d{2}-house-[A-Z]{2}-\d{2}$/.test(raceId)) return "house";
  if (/^(?:19|20)\d{2}-president$/.test(raceId)) return "president";
  return null;
}

export function yearFromRaceId(raceId: string | null | undefined): number | null {
  if (!raceId) return null;
  const match = /^((?:19|20)\d{2})-/.exec(raceId);
  if (!match?.[1]) return null;
  return parseCycle(match[1]);
}

export function isStatePanelMessage(message: string): boolean {
  const text = message.trim();
  return (/Stored (?:Senate and House|Senate|House|presidential) race ids/i.test(text) || /^Page context:\s*browsing\b/i.test(text));
}

export function isSingleContestScope(request: Pick<ChatRequest, "message" | "raceId">): boolean {
  const office = chamberFromRaceId(request.raceId);
  if (!request.raceId || !office) return false;
  if (!isStatePanelMessage(request.message)) return true;
  return askedChamber(request.message) === office;
}

export function isVagueRunningQuestion(message: string): boolean {
  const text = visitorQuestion(message).trim();
  if (RACE_ID.test(text)) return false;
  if (/\bpresidents?\b/i.test(text)) return false;
  return VAGUE_RUNNING.some((pattern) => pattern.test(text));
}

const ALIGNMENT: readonly RegExp[] = [
  /\bwhose views\b/i,
  /\bviews align\b/i,
  /\balign(?:s|ed)? with (?:my|our)\b/i,
  /\bwho shares my (?:views|values|positions|politics)\b/i,
  /\bviewpoint\b/i,
  /\bwhose (?:positions|policies) match\b/i,
  /\bwho agrees with me\b/i,
  /\bwhich candidate(?:'s|s)? views\b/i,
  /\bclosest to my (?:views|values|positions)\b/i,
];

export function isAlignmentRequest(message: string): boolean {
  return ALIGNMENT.some((pattern) => pattern.test(message));
}

export const CLARIFY_RACE_MARKDOWN = clarifyRaceMarkdown();

function parse(text: string) {
  const question = visitorQuestion(text);
  const zip = question.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  const state = stateMentionedIn(question) ?? undefined;
  const number = question.match(/(?<!school\s)\bdistrict\s*#?(\d{1,2})\b/i)?.[1] ??
    question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1] ??
    (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`))?.[1] : undefined);
  const office: ChatRequest["office"] = number ? "house" :
    /\bgovernor\b/i.test(question) ? "governor" : askedChamber(question) ?? undefined;
  const cycle = cycleMentionedIn(question.replace(/\d{5}-\d{4}/g, "")) ?? undefined;
  return { state, office, zip, district: number?.padStart(2, "0"), cycle };
}

export function resolveEntities(message: string, asked: Partial<ChatRequest> = {}): ChatRequest {
  const current = parse(message);
  const prior = asked.history?.slice().reverse().filter(t => t.role === "user") .map(t => parse(t.text)).find(t => t.state || t.office || t.zip);
  const pinned = asked.raceId || asked.candidateId;
  const zip = (pinned ? asked.zip ?? current.zip : current.zip ?? (current.state ? undefined : asked.zip)) ?? (!current.state && !asked.state ? prior?.zip : undefined);
  const state = (pinned ? asked.state ?? stateFromRaceId(asked.raceId) ?? current.state : current.state ?? (current.zip && !asked.districts?.length ? undefined : asked.state)) ?? (!zip ? prior?.state : undefined);
  const inherit = !current.zip && (!state || state === prior?.state);
  const office = asked.office ?? chamberFromRaceId(asked.raceId) ?? current.office ?? (inherit ? prior?.office : undefined);
  const district = asked.raceId?.match(/house-..-(\d\d)$/)?.[1] ?? current.district ??
    (inherit && office === "house" ? prior?.district : undefined);
  const cycle = asked.cycle ?? asked.year ?? yearFromRaceId(asked.raceId) ?? current.cycle ?? (inherit ? prior?.cycle : undefined);
  const year = cycle ?? (state && isStateCode(state) ? stateConfig(state).cycle : stateConfig().cycle);
  const districts = asked.districts ?? (district && office === "house" ? [district] : undefined);
  const inferred = (state && office === "senate" ? `${year}-senate-${state}` :
    state && districts?.length === 1 && office === "house" ? `${year}-house-${state}-${districts[0]}` : undefined);
  const raceId = asked.raceId ?? (inferred && expectedRaceById(inferred) ? inferred : undefined);
  return { ...asked, message, zip, state, cycle, office, raceId, districts };
}

export const ALIGNMENT_DISCLAIMER =
  "Viewpoint similarity uses public records only. This is not a voting recommendation.";

export const ASK_INTRO = askIntro();

const MAX_MESSAGE = 2000;

type AskScope = {
  kind: "year" | "state" | "race" | "candidate";
  label: string;
  cycle?: number;
  raceId?: string;
  candidateId?: string;
  panelRaceIds?: readonly string[];
  state?: string;
  zip?: string;
};

type ChatPostBody = {
  message: string;
  raceId?: string;
  candidateId?: string;
  cycle?: number;
  year?: number;
  state?: string;
  zip?: string;
  threadId?: string;
};

type ParsedChat = {
  answerMarkdown: string;
  sources: ChatSource[];
  refused: boolean;
  threadId?: string;
  mode: "alignment" | "factual" | null;
};

export function askScopeForYear(year: number): AskScope {
  return { kind: "year", label: `${year} filings`, cycle: year };
}

export function askScopeForState(
  year: number,
  postal: string,
  races: readonly Race[],
): AskScope {
  const local = stateRaces(races, postal);
  return {
    kind: "state",
    label: `${stateName(postal)} · ${year}`,
    cycle: year,
    state: postal.trim().toUpperCase(),
    panelRaceIds: local.map((race) => race.raceId),
    ...optionalId(anchorRaceId(local)),
  };
}

export function askScopeForRace(race: Pick<Race, "raceId" | "title" | "cycle">): AskScope {
  return { kind: "race", label: race.title, raceId: race.raceId, ...(race.cycle != null ? { cycle: race.cycle } : {}) };
}

export function askScopeForCandidate(input: { candidateId: string; raceId: string; displayName: string; cycle: number | null; }): AskScope {
  return {
    kind: "candidate",
    label: input.displayName,
    candidateId: input.candidateId,
    raceId: input.raceId,
    ...(input.cycle != null ? { cycle: input.cycle } : {}),
  };
}

function anchorRaceId(local: readonly Race[]): string | undefined {
  if (local.length === 0) return undefined;
  if (local.length === 1) return local[0]?.raceId;
  const senate = local.find((race) => race.office === "senate");
  if (senate) return senate.raceId;
  return local.find((race) => race.office === "house")?.raceId;
}

export function applyPagePrefix(prefix: string | undefined, message: string): string {
  const note = prefix?.trim() ?? "";
  if (!note.startsWith("Page context:")) return message.trim();
  return fitMessage(note, message.trim());
}

export function pageContextFromScope(scope: AskScope): {
  raceId?: string;
  candidateId?: string;
  cycle?: number;
  state?: string;
  zip?: string;
  messagePrefix?: string;
} {
  const prefix = stateContextPrefix(scope);
  return {
    ...(scope.raceId ? { raceId: scope.raceId } : {}),
    ...(scope.candidateId ? { candidateId: scope.candidateId } : {}),
    ...(scope.cycle != null ? { cycle: scope.cycle } : {}),
    ...(scope.state ? { state: scope.state } : {}),
    ...(scope.zip ? { zip: scope.zip } : {}),
    ...(prefix ? { messagePrefix: prefix } : {}),
    ...(scope.kind === "year" ? {} : { label: scope.label }),
  };
}

export function buildChatPayload(input: { message: string; scope: AskScope | null; threadId?: string; }): ChatPostBody {
  const text = input.message.trim();
  const scope = input.scope;
  const prefix = scope ? stateContextPrefix(scope) : null;
  const message = fitMessage(prefix, text);
  const cycle = scope?.raceId ? cycleForRace(scope.cycle, scope.raceId) : scope?.cycle;
  return {
    message,
    ...(scope?.raceId ? { raceId: scope.raceId } : {}),
    ...(scope?.candidateId ? { candidateId: scope.candidateId } : {}),
    ...(cycle != null ? { cycle, year: cycle } : {}),
    ...(scope?.state ? { state: scope.state } : {}),
    ...(scope?.zip ? { zip: scope.zip } : {}),
    ...(input.threadId ? { threadId: input.threadId } : {}),
  };
}

function cycleForRace(cycle: number | null | undefined, raceId: string): number | undefined {
  const prefix = /^(\d{4})-/.exec(raceId);
  const raceYear = prefix?.[1] ? Number(prefix[1]) : null;
  if (raceYear != null && cycle != null && cycle !== raceYear) return raceYear;
  return cycle ?? raceYear ?? undefined;
}

export function parseChatResponse(body: unknown): ParsedChat | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  if (typeof record.answer_markdown !== "string") return null;
  if (typeof record.refused !== "boolean") return null;
  const mode =
    record.mode === "alignment" || record.mode === "factual" ? record.mode : null;
  const threadId = typeof record.threadId === "string" ? record.threadId : undefined;
  return {
    answerMarkdown: record.answer_markdown,
    sources: parseSources(record.sources),
    refused: record.refused,
    mode,
    ...(threadId ? { threadId } : {}),
  };
}

export function retryAfterSeconds(header: string | null): number | null {
  if (!header) return null;
  const value = header.trim();
  if (!/^\d+$/.test(value)) return null;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return seconds;
}

function stateContextPrefix(scope: AskScope): string | null {
  if (scope.kind !== "state") return null;
  const ids = scope.panelRaceIds ?? [];
  const shown = ids.slice(0, 12);
  const extra = ids.length - shown.length;
  const list = shown.length === 0 ? "none" : shown.join(", ");
  const more = extra > 0 ? ` (+${extra} more)` : "";
  return `Page context: browsing ${scope.label}. Stored Senate and House race ids: ${list}${more}.`;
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

function optionalId(raceId: string | undefined): { raceId: string } | Record<string, never> {
  return raceId ? { raceId } : {};
}

const RACE_ID_IN_TEXT = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/g;

export type AskHistoryScope = "senate" | "house" | "president" | "mixed" | "open";

export function askHistoryScope(context: ChatContextInput): AskHistoryScope {
  const ids = new Set<string>();
  if (context.raceId) ids.add(context.raceId);
  for (const id of raceIdsIn(context.messagePrefix ?? "")) ids.add(id);
  const chambers = new Set<AskedChamber>();
  for (const id of ids) {
    const chamber = chamberFromRaceId(id);
    if (chamber) chambers.add(chamber);
  }
  if (chambers.size > 1) return "mixed";
  const only = chambers.values().next().value;
  return only ?? "open";
}

export function askHistoryKey(context: ChatContextInput): string {
  return [context.cycle ?? "", context.state ?? "", context.raceId ?? "", context.candidateId ?? "", askHistoryScope(context)].join("|");
}

export function scopeFromHistoryKey(key: string): AskHistoryScope {
  const scope = key.split("|").at(-1);
  if (
    scope === "senate" ||
    scope === "house" ||
    scope === "president" ||
    scope === "mixed" ||
    scope === "open"
  ) {
    return scope;
  }
  return "open";
}

export function shouldDropHistoryForSend(
  historyScope: AskHistoryScope | null,
  message: string,
  context: ChatContextInput,
): boolean {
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
  const oneHouse =
    page === "house" &&
    asked !== "senate" &&
    Boolean(request.raceId) &&
    (asked === "house" || !statePanel);
  const listedHouse = listed.filter((id) => chamberFromRaceId(id) === "house");
  const completePanel = statePanel && !truncated && listedHouse.length > 0 && !senateOnly && !oneHouse;
  if (!senateOnly && !oneHouse && !completePanel) return answer;

  const keep = new Set<string>();
  if (!senateOnly) {
    for (const id of listedHouse) keep.add(id);
    if (oneHouse && request.raceId) keep.add(request.raceId);
  }
  const markdown = stripHouseDistricts(answer.answer_markdown, keep);
  const keepDistrict = districtNumbers(keep);
  return {
    ...answer,
    answer_markdown: markdown.trim()
      ? markdown
      : senateOnly
        ? "No Senate filing found for that race."
        : "No House filing found for that district.",
    sources: answer.sources.filter((source) => sourceKept(source, keep, keepDistrict, senateOnly)),
  };
}

function pickScopedRaceId(
  chamber: AskedChamber,
  current: string | undefined,
  listed: readonly string[],
): string | undefined {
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
  const ids =
    chamber === "house" && raceId
      ? [raceId]
      : [...new Set(listed.filter((id) => chamberFromRaceId(id) === chamber))];
  if (raceId && chamberFromRaceId(raceId) === chamber && !ids.includes(raceId)) ids.unshift(raceId);
  const label = chamber === "senate" ? "Senate" : chamber === "house" ? "House" : "presidential";
  const list = ids.length === 0 ? "none" : ids.join(", ");
  return prefix.replace(/Stored Senate and House race ids:[^.]*\./, `Stored ${label} race ids: ${list}.`);
}

function raceIdsIn(text: string): string[] {
  return text.match(RACE_ID_IN_TEXT) ?? [];
}

function districtNumbers(ids: ReadonlySet<string>): Set<number> {
  const numbers = new Set<number>();
  for (const id of ids) {
    const match = /-(\d{2})$/.exec(id);
    if (match?.[1]) numbers.add(Number(match[1]));
  }
  return numbers;
}

function stripHouseDistricts(markdown: string, keep: ReadonlySet<string>): string {
  const keepDistrict = districtNumbers(keep);
  const lines = markdown.split("\n").filter((line) => {
    const race = HOUSE_RACE_ID.exec(line);
    HOUSE_RACE_ID.lastIndex = 0;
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

function sourceKept(
  source: ChatSource,
  keep: ReadonlySet<string>,
  keepDistrict: ReadonlySet<number>,
  senateOnly: boolean,
): boolean {
  const blob = `${source.url} ${source.title}`;
  const race = HOUSE_RACE_ID.exec(blob);
  HOUSE_RACE_ID.lastIndex = 0;
  if (race?.[1]) return keep.has(race[1]);
  const district = /\bDistrict\s+(\d+)\b/.exec(source.title);
  if (district?.[1] && /house/i.test(source.title)) return keepDistrict.has(Number(district[1]));
  if (senateOnly && /U\.S\. House/i.test(source.title)) return false;
  return true;
}

function parseSources(value: unknown): ChatSource[] {
  if (!Array.isArray(value)) return [];
  const sources: ChatSource[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.title !== "string" || typeof row.url !== "string") continue;
    if (typeof row.as_of !== "string") continue;
    sources.push({ title: row.title, url: row.url, as_of: row.as_of });
  }
  return sources;
}
