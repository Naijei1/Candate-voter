import { completeLines, resolveCitations } from "./citations";
import { GOVERNMENT_ONLY_MARKDOWN } from "./prompt";
import { stripThinking } from "./thinking";
import type { ChatAnswer, ChatSource } from "./types";

const NO_MATCH = "I couldn’t find a matching record. Try a full name, state or district, or [browse state records](/states).";

function noMatch(): ChatAnswer {
  return { outcome: "no_match", answer_markdown: NO_MATCH, sources: [], refused: true };
}

const MAX_ANSWER = 8000;
const ENTITY_ID_SOURCE =
  "\\b(?:(?:19|20)\\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\\d{2})|[HSP]\\d[A-Z]{2}\\d{5})\\b";
const URL_SOURCE = "https?:\\/\\/[^\\s)\\\">]+";

type ModelAnswer = {
  answer_markdown: string;
  sources: ChatSource[];
  refused: boolean;
};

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
  const allowedUrls = new Set([
    ...allowed.map((source) => source.url),
    ...(input.recordUrls ?? []),
  ]);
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
    return {
      answer_markdown: cap(prose),
      sources,
      refused: parsed?.refused === true,
    };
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
  return {
    answer_markdown: markdown,
    sources,
    refused: parsed.refused === true,
  };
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
  return {
    title: title.slice(0, 200),
    url: url.slice(0, 500),
    as_of: asOf.slice(0, 80),
  };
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
