import { type ChatSource, type ChatAnswer, type ChatRequest } from "./types";
import { GOVERNMENT_ONLY_MARKDOWN } from "./prompt";
import { stripThinking } from "./config";
import { aliases } from "./roster";
import { stateName } from "../data/states";
import { STATE_CODES } from "../states";
import { logReadError } from "../data/read";
import { humanRaceTitle } from "./polish";
import { executeChatTool, type ToolContext } from "./tools";
import { type PublicCandidate } from "../data/view";

export function citationIds(sources: ChatSource[], rows: ChatSource[]) {
  return rows.map(row => {
    let index = sources.findIndex(s => s.url === row.url);
    if (index < 0) index = sources.push(row) - 1;
    return { id: `[S${index + 1}]`, title: row.title };
  });
}

export function resolveCitations(text: string, sources: readonly ChatSource[], root = "") {
  const links = sources.map(source => ({
    ...source,
    url: root && source.url.startsWith(root + "/") ? source.url.slice(root.length) : source.url,
  }));
  const cited = new Set<number>();
  const markdown = text.replace(/\[S(\d+)\]/g, (_, n) => {
    cited.add(Number(n) - 1);
    const source = links[Number(n) - 1];
    return source ? `[${source.title.replace(/[\[\]]/g, "")}](${source.url})` : "";
  });
  const unique = [...new Map(links.filter((_, i) => !cited.size || cited.has(i)).map(s => [s.url, s])).values()];
  unique.sort((a, b) => Number(b.url.startsWith("/")) - Number(a.url.startsWith("/")));
  return { markdown: markdown.trim(), sources: unique };
}

export function completeLines(text: string) {
  const lines = text.trimEnd().split("\n");
  const last = lines.at(-1) ?? "";
  if (/https?:\/\/[^\s)]*$/.test(last) || !/(?:[.!?)]|\[S\d+\])$/.test(last)) {
    lines.pop();
    const sentence = last.match(/^.*[.!?](?=\s)/)?.[0];
    if (sentence && !/https?:\/\/[^\s)]*$/.test(sentence)) lines.push(sentence);
  }
  return lines.join("\n").trimEnd();
}

const NO_MATCH = "I couldn’t find a matching record. Try a full name, state or district, or [browse state records](/states).";

function noMatch(): ChatAnswer {
  return { outcome: "no_match", answer_markdown: NO_MATCH, sources: [], refused: true };
}

const MAX_ANSWER = 8000;
const ENTITY_ID_SOURCE =
  "\\b(?:(?:19|20)\\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\\d{2})|[HSP]\\d[A-Z]{2}\\d{5})\\b";
const URL_SOURCE = "https?:\\/\\/[^\\s)\\\">]+";

type ModelAnswer = { answer_markdown: string; sources: ChatSource[]; refused: boolean; };

export function finalizeAnswer(input: {
  modelText: string | null;
  root?: string;
  toolRecords: number;
  toolSources: readonly ChatSource[];
  recordUrls?: readonly string[];
  snippets?: readonly string[];
  groundedText?: string;
  toolsCalled: number;
  summaryLead?: string;
  acceptProse?: boolean;
}): ChatAnswer {
  const allowed = dedupe(input.toolSources);
  const allowedUrls = new Set([...allowed.map((source) => source.url), ...(input.recordUrls ?? [])]);
  const grounded = idsIn(input.groundedText ?? "");
  const parsed = input.modelText ? parseModelAnswer(input.modelText) : null;

  if (input.toolRecords > 0) {
    const proseAnswer = !parsed && input.acceptProse ? proseFromModelText(input.modelText) : null;
    let prose =
      parsed?.answer_markdown.trim() || proseAnswer || summaryFromSnippets(input.snippets ?? [], input.summaryLead);
    if (proseAnswer && (hasUngroundedId(prose, grounded) || hasUngroundedUrl(prose, allowedUrls))) {
      prose = summaryFromSnippets(input.snippets ?? [], input.summaryLead);
    }
    if (hasUngroundedId(prose, grounded) || hasUngroundedUrl(prose, allowedUrls)) {
      return noMatch();
    }
    if (!parsed && /\[S\d+\]/.test(prose)) {
      const resolved = resolveCitations(prose, input.toolSources, input.root);
      if (!resolved.markdown || !resolved.sources.length) return noMatch();
      return { outcome: "answered", answer_markdown: cap(resolved.markdown), sources: resolved.sources, refused: false };
    }
    const cited = (parsed?.sources ?? []).filter((source) => allowedUrls.has(source.url));
    const sources = cited.length > 0 ? cited : allowed;
    if (!sources.length || prose === NO_MATCH) return noMatch();
    return { answer_markdown: cap(prose), sources, refused: parsed?.refused === true };
  }

  const text = parsed?.answer_markdown.trim() || input.modelText?.trim();
  if (text?.replace(/^[“"'‘]|[”"'’]$/g, "").replace(/\s+/g, " ").trim() === GOVERNMENT_ONLY_MARKDOWN) {
    return { outcome: "out_of_scope", answer_markdown: text, refused: true, sources: [] };
  }
  if (input.toolsCalled || !text || hasUngroundedId(text, grounded) || hasUngroundedUrl(text, allowedUrls)) {
    return noMatch();
  }
  return { answer_markdown: cap(text), sources: [], refused: parsed?.refused ?? false, outcome: "answered" };
}

export function parseModelAnswer(text: string): ModelAnswer | null {
  const parsed = parseJsonObject(text);
  if (!parsed) return null;
  const markdown = parsed.answer_markdown;
  if (typeof markdown !== "string" || markdown.trim().length === 0) return null;
  const sources = Array.isArray(parsed.sources)
    ? parsed.sources.flatMap((item) => {
        const source = cleanSource(item);
        return source ? [source] : [];
      })
    : [];
  return { answer_markdown: markdown, sources, refused: parsed.refused === true };
}

export function idsIn(text: string): Set<string> {
  return new Set(text.match(new RegExp(ENTITY_ID_SOURCE, "g")) ?? []);
}

export function proseFromModelText(text: string | null): string | null {
  if (!text) return null;
  let body = stripThinking(text);
  for (let start = body.indexOf("{"); start !== -1; start = body.indexOf("{", start + 1)) {
    const end = balancedEnd(body, start);
    if (end === -1) continue;
    const candidate = tryParse(body.slice(start, end + 1));
    if (candidate && typeof candidate.answer_markdown === "string") {
      body = body.slice(0, start) + body.slice(end + 1);
      break;
    }
  }
  const cut = body.search(/\{\s*"answer_markdown"\s*:/);
  if (cut !== -1 && balancedEnd(body, cut) === -1) body = body.slice(0, cut);
  body = body
    .replace(/```(?:json)?/gi, "")
    .replace(/^\s*\*\*answer_markdown:\*\*.*$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return body.length > 0 ? body : null;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const body = stripThinking(text).replace(/```(?:json)?/gi, "").trim();
  const direct = tryParse(body);
  if (direct) return direct;
  let firstObject: Record<string, unknown> | null = null;
  for (let start = body.indexOf("{"); start !== -1; start = body.indexOf("{", start + 1)) {
    const end = balancedEnd(body, start);
    if (end === -1) continue;
    const candidate = tryParse(body.slice(start, end + 1));
    if (!candidate) continue;
    if (typeof candidate.answer_markdown === "string" && candidate.answer_markdown.trim().length > 0) {
      return candidate;
    }
    firstObject ??= candidate;
  }
  return firstObject;
}

function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i += 1;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function tryParse(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function cleanSource(value: unknown): ChatSource | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.title !== "string" ||
    typeof record.url !== "string" ||
    typeof record.as_of !== "string"
  ) {
    return null;
  }
  const title = record.title.trim();
  const url = record.url.trim();
  const asOf = record.as_of.trim();
  if (!title || !url || !asOf) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { title: title.slice(0, 200), url: url.slice(0, 500), as_of: asOf.slice(0, 80) };
}

function hasUngroundedId(answer: string, grounded: Set<string>): boolean {
  for (const id of idsIn(answer)) {
    if (!grounded.has(id)) return true;
  }
  return false;
}

function hasUngroundedUrl(answer: string, allowed: Set<string>): boolean {
  if (/\]\(\//.test(answer)) return true;
  const matches = answer.match(new RegExp(URL_SOURCE, "gi")) ?? [];
  for (const match of matches) {
    const url = match.replace(/[.,]$/, "");
    if (!allowed.has(url)) return true;
  }
  return false;
}

function summaryFromSnippets(snippets: readonly string[], lead = "Based on public FEC records:"): string {
  const lines = snippets.slice(0, 12).map((snippet) => `- ${snippet}`);
  if (lines.length === 0) return NO_MATCH;
  return `${lead}\n\n${lines.join("\n")}`;
}

function dedupe(sources: readonly ChatSource[]): ChatSource[] {
  const seen = new Set<string>();
  const unique: ChatSource[] = [];
  for (const source of sources) {
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    unique.push(source);
  }
  return unique.slice(0, 12);
}

function cap(text: string): string {
  return text.length > MAX_ANSWER ? completeLines(text.slice(0, MAX_ANSWER)) || NO_MATCH : text;
}

export const NO_PARTY_RECORD_MARKDOWN =
  "I don't have that record. THE VOTE has party records for the current U.S. Senators and Representatives, the 50 governors, and past presidents and vice presidents. I won't guess a party.";

type Row = { obj: Record<string, unknown>; scalars: Record<string, string> };

const PARTY_TERMS: ReadonlyArray<[RegExp, string]> = [
  [/\bdemocratic[\s-]republican\b/gi, "democratic-republican"],
  [/\bnational union\b/gi, "national union"],
  [/\bdemocratic[\s-]farmer[\s-]labor\b|\bDFL\b/gi, "democratic"],
  [/\bdemocrat(?:ic|s)?\b/gi, "democratic"],
  [/\brepublicans?\b|\bGOP\b/gi, "republican"],
  [/\bindependents?\b/gi, "independent"],
  [/\blibertarians?\b/gi, "libertarian"],
  [/\bgreen party\b/gi, "green"],
  [/\bconstitution party\b/gi, "constitution"],
  [/\bwhigs?\b/gi, "whig"],
  [/\bfederalists?\b/gi, "federalist"],
  [/\bprogressive party\b/gi, "progressive"],
];

export function partyTerms(text: string): Set<string> {
  const found = new Set<string>();
  let rest = text;
  for (const [pattern, term] of PARTY_TERMS) {
    if (new RegExp(pattern.source, pattern.flags).test(rest)) found.add(term);
    rest = rest.replace(new RegExp(pattern.source, pattern.flags), " ");
  }
  return found;
}

function clean(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function partyRows(value: unknown, inherited: Record<string, string> = {}, into: Row[] = []): Row[] {
  if (!value || typeof value !== "object") return into;
  if (Array.isArray(value)) {
    for (const item of value) partyRows(item, inherited, into);
    return into;
  }
  const obj = value as Record<string, unknown>;
  const scalars: Record<string, string> = { ...inherited };
  for (const [key, child] of Object.entries(obj)) {
    if (typeof child === "string") scalars[key] = child;
  }
  if (typeof obj.displayName === "string" && typeof obj.partyLabel === "string") into.push({obj:{...obj,name:obj.displayName,party:obj.partyLabel},scalars});
  if (typeof obj.party === "string" && obj.party.trim()) into.push({ obj, scalars });
  for (const child of Object.values(obj)) partyRows(child, scalars, into);
  return into;
}

const STOP = new Set(["the", "of", "from", "in", "a", "an", "and", "current", "currently", "sitting", "state", "u", "s", "us", "for", "representing", "who"]);
const OFFICE_WORDS: Record<string, "governor" | "senate" | "house" | "other"> = {
  governor: "governor",
  gov: "governor",
  senator: "senate",
  senators: "senate",
  sen: "senate",
  representative: "house",
  representatives: "house",
  rep: "house",
  congressman: "house",
  congresswoman: "house",
  congressperson: "house",
  mayor: "other",
  president: "other",
  vice: "other",
  lieutenant: "other",
  attorney: "other",
  general: "other",
  secretary: "other",
  treasurer: "other",
  auditor: "other",
  commissioner: "other",
  judge: "other",
  sheriff: "other",
  councilman: "other",
  councilwoman: "other",
  council: "other",
  speaker: "other",
};

const STATE_BY_NAME = new Map<string, string>();
for (const code of STATE_CODES) STATE_BY_NAME.set(clean(stateName(code)), code);

type Subject = { offices: Set<"governor" | "senate" | "house" | "other">; state: string | null; nameTokens: string[] };

function parseSubject(subject: string): Subject {
  let text = ` ${clean(subject)} `;
  let state: string | null = null;
  for (const [name, code] of [...STATE_BY_NAME].sort((a, b) => b[0].length - a[0].length)) {
    if (text.includes(` ${name} `)) {
      state = code;
      text = text.replace(` ${name} `, " ");
      break;
    }
  }
  const offices = new Set<"governor" | "senate" | "house" | "other">();
  const nameTokens: string[] = [];
  for (const word of text.split(" ").filter(Boolean)) {
    if (STOP.has(word)) continue;
    const office = OFFICE_WORDS[word];
    if (office) offices.add(office);
    else nameTokens.push(word);
  }
  return { offices, state, nameTokens };
}

function rowMatches(row: Row, subject: Subject): boolean {
  if (subject.offices.has("other")) return false;
  const officeKind = clean(row.scalars.office ?? "");
  if (subject.offices.size > 0) {
    const wanted = [...subject.offices][0];
    if (officeKind !== wanted) return false;
  }
  if (subject.state) {
    const code = (row.scalars.state ?? "").toUpperCase();
    const named = clean(row.scalars.stateName ?? "");
    if (code !== subject.state && named !== clean(stateName(subject.state))) return false;
  }
  if (subject.nameTokens.length > 0) {
    const name = typeof row.obj.name === "string" ? [...aliases(row.obj.name)].flatMap(n=>clean(n).split(" ")).filter(Boolean) : [];
    if (name.length === 0) return false;
    const surname = subject.nameTokens[subject.nameTokens.length - 1];
    if (!name.includes(surname)) return false;
    for (const token of subject.nameTokens.slice(0, -1)) {
      if (!name.some((part) => part === token || part[0] === token[0])) return false;
    }
  } else if (subject.offices.size === 0 && !subject.state) {
    return false;
  }
  if (subject.nameTokens.length === 0 && !subject.state) return false;
  return true;
}

function partiesOf(rows: readonly Row[]): Set<string> {
  const found = new Set<string>();
  for (const row of rows) for (const term of partyTerms(String(row.obj.party))) found.add(term);
  return found;
}

function label(row: Row): string {
  const name = typeof row.obj.name === "string" ? row.obj.name : "This person";
  const seat = typeof row.obj.seat === "string" ? row.obj.seat : typeof row.scalars.office === "string" && row.scalars.stateName ? `${row.scalars.office}, ${row.scalars.stateName}` : null;
  return `- **${name}**${seat ? ` (${seat})` : ""}: ${String(row.obj.party)}`;
}

export function missingRecordCall(subjectText: string, contents: readonly unknown[]): { tool: string; input: Record<string, unknown> } | null {
  const subject = parseSubject(subjectText);
  if (!subject.state || subject.nameTokens.length > 0 || subject.offices.size !== 1) return null;
  if (partyRows(contents).some((row) => rowMatches(row, subject))) return null;
  const office = [...subject.offices][0];
  if (office === "governor") return { tool: "get_state_executives", input: { state: subject.state } };
  if (office === "senate" || office === "house") return { tool: "list_officeholders", input: { state: subject.state, office } };
  return null;
}

type GroundedAnswer = { answer_markdown: string; sources: ChatSource[]; refused: boolean };

export function groundPartyClaims<T extends GroundedAnswer>(input: {
  subject: string;
  answer: T;
  contents: readonly unknown[];
  sources: readonly ChatSource[];
}): T {
  const subject = parseSubject(input.subject);
  const matched = partyRows(input.contents).filter((row) => rowMatches(row, subject));
  if (matched.length === 0) {
    return { ...input.answer, answer_markdown: NO_PARTY_RECORD_MARKDOWN, sources: [], refused: true };
  }
  const supported = partiesOf(matched);
  const claimed = partyTerms(input.answer.answer_markdown);
  const everyClaimSupported = claimed.size > 0 && [...claimed].every((term) => supported.has(term));
  if (everyClaimSupported) return input.answer;
  const lines = [...new Set(matched.slice(0, 6).map(label))];
  return {
    ...input.answer,
    answer_markdown: `From THE VOTE's records:\n\n${lines.join("\n")}`,
    sources: input.sources.slice(0, 6) as T["sources"],
    refused: false,
  };
}

const INSUFFICIENT =
  "Based on public FEC records, these **FEC Form 2 filings** include name, party, race, and dates. Those filings do not include votes or position statements, so I can't compare viewpoints. This is not an endorsement.";

const ALIGNMENT_NEEDS_RACE_MARKDOWN = `${INSUFFICIENT}

Which state or race should I cite? For example, U.S. Senate, California.`;

export const ALIGNMENT_DISABLED_MARKDOWN =
  "I can't compare viewpoints or tell you who to support. Based on public FEC records, THE VOTE lists FEC Form 2 filings. Ask about a race, candidate, or filing and I will cite that record.";

export async function answerAlignment(input: { request: ChatRequest; ctx: ToolContext; }): Promise<ChatAnswer | { unavailable: true; message: string }> {
  const refreshedAt = await refreshedAtFrom(input.ctx);
  if (input.request.raceId) {
    return withFreshness(
      await fromTool(await executeChatTool("get_race", { raceId: input.request.raceId }, input.ctx), "race"),
      refreshedAt,
    );
  }
  if (input.request.candidateId) {
    return withFreshness(
      await fromTool(await executeChatTool("get_candidate", { candidateId: input.request.candidateId }, input.ctx), "candidate"),
      refreshedAt,
    );
  }
  if (input.request.state || input.request.zip) {
    const where = input.request.state
      ? stateName(input.request.state)
      : `ZIP ${input.request.zip}`;
    return {
      answer_markdown: `${INSUFFICIENT}\n\nThis page is ${where}. Name a race there if you want a citation.`,
      sources: [],
      refused: false,
      mode: "alignment",
      refreshedAt,
    };
  }
  return { answer_markdown: ALIGNMENT_NEEDS_RACE_MARKDOWN, sources: [], refused: false, mode: "alignment", refreshedAt };
}

async function refreshedAtFrom(ctx: ToolContext): Promise<string | null> {
  try {
    return (await ctx.repo.getWatermark())?.updatedAt ?? null;
  } catch (error) {
    logReadError("getWatermark", error);
    return null;
  }
}

function withFreshness(
  answer: ChatAnswer | { unavailable: true; message: string },
  refreshedAt: string | null,
): ChatAnswer | { unavailable: true; message: string } {
  if ("unavailable" in answer) return answer;
  return { ...answer, refreshedAt };
}

function fromTool(
  result: Awaited<ReturnType<typeof executeChatTool>>,
  kind: "race" | "candidate",
): ChatAnswer | { unavailable: true; message: string } {
  if (!result.ok) {
    if (result.unavailable) return { unavailable: true, message: result.message };
    return {
      answer_markdown: `${INSUFFICIENT}\n\nI couldn't look up that record (${result.message}).`,
      sources: [],
      refused: true,
      mode: "alignment",
    };
  }
  const candidates = readCandidates(result.content);
  const title = readTitle(result.content);
  if (result.records === 0 || (kind === "race" && !title && candidates.length === 0)) {
    return {
      answer_markdown: `Nothing in the public FEC records matched that, so I can't compare viewpoints.\n\n${INSUFFICIENT}`,
      sources: [],
      refused: true,
      mode: "alignment",
    };
  }
  const lines = candidates.slice(0, 12).map((candidate) => {
    const party = candidate.partyCode
      ? `${candidate.partyLabel} (${candidate.partyCode})`
      : candidate.partyLabel;
    const note = candidate.multiFilingNote ? ` ${candidate.multiFilingNote}` : "";
    return `- **${candidate.displayName}** — ${party}.${note}`;
  });
  const extra = candidates.length - lines.length;
  const heading = title ? `**Filings on file for ${title}:**` : "**Filings on file:**";
  const more =
    extra > 0
      ? `\n\n${extra} more filing${extra === 1 ? "" : "s"} are on the race page linked below.`
      : "";
  const list = lines.length > 0 ? `\n\n${heading}\n\n${lines.join("\n")}${more}` : "";
  return {
    answer_markdown: `I can't compare viewpoints from public FEC records.\n\n${INSUFFICIENT}${list}`,
    sources: result.sources,
    refused: false,
    mode: "alignment",
  };
}

function readCandidates(content: Record<string, unknown>): PublicCandidate[] {
  const direct = content.candidates;
  if (Array.isArray(direct)) return direct.filter(isCandidate);
  const one = content.candidate;
  if (isCandidate(one)) return [one];
  return [];
}

function readTitle(content: Record<string, unknown>): string | null {
  const race = content.race;
  if (!race || typeof race !== "object" || Array.isArray(race)) return null;
  const record = race as { title?: unknown; raceId?: unknown; office?: unknown; cycle?: unknown; };
  if (typeof record.raceId === "string") {
    return humanRaceTitle({
      raceId: record.raceId,
      title: typeof record.title === "string" ? record.title : null,
      office: typeof record.office === "string" ? record.office : null,
      cycle: typeof record.cycle === "number" ? record.cycle : null,
    });
  }
  return typeof record.title === "string" && record.title.trim() ? record.title.trim() : null;
}

function isCandidate(value: unknown): value is PublicCandidate {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as { displayName?: unknown; partyLabel?: unknown };
  return typeof record.displayName === "string" && typeof record.partyLabel === "string";
}
