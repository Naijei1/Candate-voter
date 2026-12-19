import { houseContestTitle } from "../data/at-large";
import { stateName, isPostalState } from "../data/states";
import { collapseRepeatedParty } from "../format";
import { type ChatAnswer, type ChatSource, alignedCycle, type ChatMode, type ChatRequest } from "./types";
import { isResourceId } from "../api/ids";
import { GOVERNOR_SOURCE_HOSTS } from "../governors/source-hosts";
import { normalizeZip } from "../lookup/zip-view";
import electionOffices from "../../../data/state-election-offices.json";
const RACE_SLUG_SOURCE = "(?:19|20)\\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\\d{2})";
const RACE_SLUG_EXACT = new RegExp(`^${RACE_SLUG_SOURCE}$`);

export function labelForRaceId(raceId: string): string | null { const president = /^((?:19|20)\d{2})-president$/.exec(raceId);
  if (president?.[1]) return `${president[1]} U.S. presidential filings`; const senate = /^(?:19|20)\d{2}-senate-([A-Z]{2})$/.exec(raceId);
  if (senate?.[1]) return `U.S. Senate, ${stateName(senate[1])}`; const house = /^(?:19|20)\d{2}-house-([A-Z]{2})-(\d{2})$/.exec(raceId);
  if (house?.[1] && house[2]) return houseContestTitle(house[1], house[2]); return null; }

export function isRaceSlug(value: string): boolean { return RACE_SLUG_EXACT.test(value.trim()); }

export function recordTitle(race: { raceId: string; title?: string | null }) {
  return race.title && !isRawVisitorKey(race.title) ? race.title : labelForRaceId(race.raceId) ?? "THE VOTE record"; }

export function displayText(text: string) {
  return collapseRepeatedParty(text.replace(/\((\w+), partyLabel: ([^)]+)\)/g,"$2 ($1)").replace(/partyLabel: */g,"").replace(/FEC Form 2 filings stored in this site's database/gi,"public FEC records")); }

export function canonicalUrl(url: string): string { try { const parsed = new URL(url.trim()); parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase(); if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    const params = [...parsed.searchParams.entries()].filter(([key]) => !/^utm_/i.test(key));
    params.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])); parsed.search = "";
    for (const [key, value] of params) parsed.searchParams.append(key, value); return parsed.toString(); } catch { return url.trim(); } }
type ChatFailureCode = "timeout" | "model_unavailable" | "incomplete";
export const CHAT_TIMEOUT_MESSAGE = "The answer took too long. Try a narrower question.";
export const CHAT_INCOMPLETE_MESSAGE = "The answer was incomplete. Try one race at a time.";
export const CHAT_MODEL_UNAVAILABLE_MESSAGE = "The model is unavailable.";

export function isAbortError(error: unknown): boolean { if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : ""; return name === "AbortError" || name === "TimeoutError"; }
export class ChatUnavailableError extends Error { readonly code?: ChatFailureCode;
  constructor(message: string, code?: ChatFailureCode) { super(message); this.name = "ChatUnavailableError"; this.code = code; } }

export function unavailableBody(error: unknown): { error: "unavailable"; message: string; code?: ChatFailureCode; } {
  if (error instanceof ChatUnavailableError) { return { error: "unavailable", message: error.message, ...(error.code ? { code: error.code } : {}) }; }
  const name = error instanceof Error ? error.name : "Error"; console.error(`Chat failed: ${name}`);
  return { error: "unavailable", message: CHAT_MODEL_UNAVAILABLE_MESSAGE, code: "model_unavailable" }; }
export const MAX_CHAT_MESSAGE = 2000;
export const THREAD_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/;
export type ChatErrorKind = | "bad_request" | "rate_limit" | "unavailable" | "network" | "timeout" | "model_unavailable" | "incomplete";
export type ChatContextInput = { raceId?: string; candidateId?: string; cycle?: number; state?: string; zip?: string; messagePrefix?: string; label?: string; };
type CitationView = { href: string; external: boolean; };
export type InlineNode = | { type: "text"; text: string } | { type: "bold"; children: InlineNode[] }
  | { type: "link"; href: string; external: boolean; children: InlineNode[] };
type MarkdownBlock = | { type: "h"; level: 1 | 2 | 3; inlines: InlineNode[] } | { type: "p"; lines: InlineNode[][] }
  | { type: "ul"; items: InlineNode[][] } | { type: "ol"; items: InlineNode[][] };
type CitationOptions = { origin?: string; basePath?: string; };

export function citationLabel(source: { title: string; url: string }): string { const url = source.url.trim(); const title = displayText(source.title).trim();
  if (title && title !== url && !looksLikeUrl(title) && !isRaceSlug(title) && !isRawVisitorKey(title)) {
    return title.replace(/\bFEC Form 2\b/g, "Statement of candidacy (Form 2)"); } return friendlyFromUrl(url) ?? "Source"; }

export function buildChatRequestBody(input: Omit<ChatRequest, "history" | "districts" | "office" | "year">): { ok: true; body: ChatRequest } | { ok: false; reason: "empty" | "too_long" } {
  const message = input.message.trim(); if (message.length === 0) return { ok: false, reason: "empty" };
  if (message.length > MAX_CHAT_MESSAGE) return { ok: false, reason: "too_long" }; const threadId = input.threadId && THREAD_ID.test(input.threadId) ? input.threadId : undefined;
  const cycle = alignedCycle(input.cycle, input.raceId); const state = readPostal(input.state); const zip = readZip(input.zip);
  return { ok: true, body: { message, ...(input.raceId ? { raceId: input.raceId } : {}), ...(input.candidateId ? { candidateId: input.candidateId } : {}),
      ...(cycle != null ? { cycle, year: cycle } : {}), ...(state ? { state } : {}), ...(zip ? { zip } : {}), ...(threadId ? { threadId } : {}), }, }; }
type ChatSuccess = Pick<ChatAnswer, "answer_markdown" | "sources" | "refused" | "suggestions"> & { ok: true;
  mode: ChatMode | null; threadId?: string; context?: ChatContextInput; };
export type ChatCallResult = ChatSuccess | { ok: false; kind: ChatErrorKind; retryAfterSeconds: number | null };

export function parseChatSuccess(data: unknown): ChatSuccess | { ok: false } { if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false };
  const record = data as Record<string, unknown>; if (typeof record.answer_markdown !== "string") return { ok: false };
  const raw = record.context as Record<string, unknown> | undefined; const context = raw && typeof raw === "object" ? {
    state: typeof raw.state === "string" ? readPostal(raw.state) : undefined, raceId: typeof raw.raceId === "string" && isResourceId(raw.raceId) ? raw.raceId : undefined,
    cycle: typeof raw.cycle === "number" ? raw.cycle : undefined, zip: typeof raw.zip === "string" ? readZip(raw.zip) : undefined, } : undefined;
  const answer = record.answer_markdown.trim(); if (!answer || answer.length > 20_000) return { ok: false };
  return { ok: true, answer_markdown: record.answer_markdown, ...(context ? { context } : {}),
    ...(Array.isArray(record.suggestions) ? {suggestions:record.suggestions.filter((s):s is string=>typeof s==="string").slice(0,4)} : {}),
    sources: sourceCards(record.sources), refused: record.refused === true, mode: record.mode === "alignment" || record.mode === "factual" ? record.mode : null,
    ...(typeof record.threadId === "string" && THREAD_ID.test(record.threadId) ? { threadId: record.threadId } : {}), }; }

export function parseRetryAfterSeconds(header: string | null, nowMs: number): number | null { if (header == null) return null;
  const trimmed = header.trim(); if (!trimmed) return null; if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const when = Date.parse(trimmed); if (Number.isNaN(when)) return null; return Math.max(0, Math.ceil((when - nowMs) / 1000)); }

export function classifyChatStatus(status: number): ChatErrorKind { if (status === 400) return "bad_request"; if (status === 429) return "rate_limit"; return "unavailable"; }

export function chatFailureCode(data: unknown): ChatFailureCode | null { if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const code = (data as { code?: unknown }).code; if (code === "timeout" || code === "model_unavailable" || code === "incomplete") return code; return null; }

export function errorCopy(kind: ChatErrorKind, remainingSeconds: number | null): string {
  if (kind === "bad_request") return "Please shorten or rephrase your question (max 2,000 characters)."; if (kind === "rate_limit") {
    if (remainingSeconds != null && remainingSeconds > 0) { return `Too many questions right now — wait ${waitPhrase(remainingSeconds)} and retry.`; }
    if (remainingSeconds === 0) return "Too many questions right now. You can retry."; return "Too many questions right now — wait a minute and retry."; }
  if (kind === "network") return "Check your connection and try again."; if (kind === "timeout") return CHAT_TIMEOUT_MESSAGE;
  if (kind === "incomplete") return CHAT_INCOMPLETE_MESSAGE; if (kind === "model_unavailable") return CHAT_MODEL_UNAVAILABLE_MESSAGE;
  return "Answers are temporarily unavailable. Try again shortly."; }

export function rateLimitRemainingSeconds(retryAtMs: number | null, nowMs: number): number { if (retryAtMs == null) return 0;
  return Math.max(0, Math.ceil((retryAtMs - nowMs) / 1000)); }
const APP_ORIGINS = new Set(["https://voter.naijei.com", "https://main.d253xhq1uabld3.amplifyapp.com"]);
const SOURCE_HOSTS = new Set([ "api.open.fec.gov", "docquery.fec.gov", "www.fec.gov", "apps.legislature.ky.gov", "elect.ky.gov", "governor.ky.gov", "govoteky.com",
  "ltgovernor.ky.gov", "treasury.ky.gov", "vrsws.sos.ky.gov", "web.sos.ky.gov", "www.ag.ky.gov", "www.auditor.ky.gov", "www.govote.ky.gov", "www.kyagr.com", "www.sos.ky.gov",
  "bioguide.congress.gov", "clerk.house.gov", "comer.house.gov", "guthrie.house.gov", "halrogers.house.gov", "oversight.house.gov", "www.mcconnell.senate.gov",
  "www.paul.senate.gov", "www.senate.gov", "geocoding.geo.census.gov", "tigerweb.geo.census.gov", "www.census.gov",
  "ballotpedia.org", "charlesbookerky.org", "kentuckylantern.com", "www.courier-journal.com", "www.kentucky.com", "github.com", "whogoverns.org", "theunitedstates.io", "unitedstates.github.io", "www.usa.gov",
  ...GOVERNOR_SOURCE_HOSTS, ...Object.values(electionOffices.offices as Record<string, string>).map((href) => new URL(href).hostname), ]);

function congressHost(hostname: string): boolean { return /^(?:[a-z0-9-]+\.)+(?:senate|house)\.gov$/.test(hostname); }

export function citationLink(url: string, options: CitationOptions = {}): CitationView | null { const text = url.trim();
  if (!text || text.length > 2_000 || /[\u0000-\u001F\s\\]/.test(text)) return null;
  if (text.startsWith("/") && !text.startsWith("//")) return { href: text, external: false }; let parsed: URL;
  try { parsed = new URL(text); } catch { return null; } if (parsed.username || parsed.password) return null;
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.origin === options.origin || APP_ORIGINS.has(parsed.origin)) { const base = (options.basePath ?? "").replace(/\/+$/, "");
    const path = base && (parsed.pathname === base || parsed.pathname.startsWith(`${base}/`)) ? parsed.pathname.slice(base.length) || "/" : parsed.pathname;
    if (path.startsWith("//")) return null; return { href: `${path}${parsed.search}${parsed.hash}`, external: false }; }
  if (parsed.protocol !== "https:" || parsed.port) return null;
  if (!SOURCE_HOSTS.has(parsed.hostname) && !congressHost(parsed.hostname)) return null; return { href: parsed.toString(), external: true }; }

export function parseMarkdown(source: string, options: CitationOptions = {}): MarkdownBlock[] { const blocks: MarkdownBlock[] = [];
  let active: Exclude<MarkdownBlock, { type: "h" }> | undefined; const inline = (line: string) => parseInlines(line, options, false);
  for (const line of source.split(/\r\n?|\n/)) { if (!line.trim()) { active = undefined; continue; }
    const heading = /^(#{1,3})\s+(\S.*)$/.exec(line); const item = /^([-*]|\d+\.)\s+(.+)$/.exec(line);
    if (heading) { const level = heading[1]?.length === 1 ? 1 : heading[1]?.length === 2 ? 2 : 3;
      blocks.push({ type: "h", level, inlines: inline(heading[2] ?? "") }); active = undefined; } else if (item) { const type = item[1]?.endsWith(".") ? "ol" : "ul";
      const nodes = inline(item[2] ?? ""); if (active && active.type !== "p" && active.type === type) active.items.push(nodes);
      else { const list = { type, items: [nodes] } satisfies MarkdownBlock; active = list; blocks.push(list); } } else {
      if (active?.type !== "p") { active = { type: "p", lines: [] }; blocks.push(active); } active.lines.push(inline(line)); } } return blocks; }

export function plainText(nodes: InlineNode[]): string { return nodes.map(node => node.type === "text" ? node.text : plainText(node.children)).join(""); }

export function sourceCards(value: unknown): ChatSource[] { if (!Array.isArray(value)) return []; return value.flatMap(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return []; const { title, url, as_of } = item as Partial<ChatSource>;
    if (typeof title !== "string" || typeof url !== "string" || typeof as_of !== "string") return [];
    const card = { title: title.trim(), url: url.trim(), as_of: as_of.trim() }; return card.title && card.url && card.as_of ? [card] : []; }); }

function parseInlines(text: string, options: CitationOptions, inBold: boolean): InlineNode[] { const nodes: InlineNode[] = [];
  let buffer = ""; const flush = () => { if (!buffer) return; nodes.push({ type: "text", text: buffer }); buffer = ""; };
  for (let index = 0; index < text.length; ) { if (!inBold && text.startsWith("**", index)) { const end = text.indexOf("**", index + 2);
      if (end > index + 2) { flush(); nodes.push({ type: "bold", children: parseInlines(text.slice(index + 2, end), options, true) }); index = end + 2; continue; } }
    if (text[index] === "[") { const close = text.indexOf("]", index + 1);
      if (close > index + 1 && text[close + 1] === "(") { const endParen = linkDestinationEnd(text, close + 2);
        if (endParen > close + 2) { const label = text.slice(index + 1, close); const rawHref = text.slice(close + 2, endParen).trim();
          const link = label.trim() ? citationLink(rawHref, options) : null; if (link) { flush(); const safe = linkText(label, rawHref); nodes.push({
              type: "link", href: link.href, external: link.external, children: safe ? [{ type: "text", text: safe }] : parseInlines(label, options, inBold), }); } else { buffer += label; }
          index = endParen + 1; continue; } } } buffer += text[index]; index += 1; } flush(); return nodes; }

function linkDestinationEnd(text: string, start: number): number { let depth = 0;
  for (let index = start; index < text.length; index += 1) { if (text[index] === "(") depth += 1;
    if (text[index] === ")") { if (depth === 0) return index; depth -= 1; } } return -1; }

function looksLikeUrl(value: string): boolean { return /^https?:\/\//i.test(value) || value.startsWith("/"); }

function isRawVisitorKey(value: string): boolean { const cleaned = value.trim(); if (isRaceSlug(cleaned)) return true;
  if (/^[HSP]\d[A-Z]{2}\d{5}$/.test(cleaned)) return true; if (/^\d{4,}$/.test(cleaned)) return true;
  if (/\bpartyLabel\b/i.test(cleaned) || /\bdatabase\b/i.test(cleaned)) return true; return false; }

function friendlyFromUrl(url: string): string | null { const match = /((?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2}))/.exec(url);
  return match?.[1] ? labelForRaceId(match[1]) : null; }

function linkText(label: string, href: string): string | null { const trimmed = label.trim();
  if (!looksLikeUrl(trimmed) && trimmed !== href.trim() && !isRaceSlug(trimmed)) return null; return citationLabel({ title: trimmed, url: href }); }

export function readPostal(value: string | null | undefined): string | undefined { const postal = value?.trim().toUpperCase() ?? "";
  return isPostalState(postal) ? postal : undefined; }

export function readZip(value: string | null | undefined): string | undefined { if (!value) return undefined; return normalizeZip(value) ?? undefined; }

function waitPhrase(seconds: number): string { if (seconds < 60) return seconds === 1 ? "1 second" : `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60); return minutes === 1 ? "1 minute" : `${minutes} minutes`; }
export const CHAT_TIMEOUT_MS = 25_000;
export class ChatCancelled extends Error { constructor() { super("cancelled"); this.name = "ChatCancelled"; } }

export async function postChatMessage(input: { body: ChatRequest; signal?: AbortSignal; fetchImpl?: typeof fetch; timeoutMs?: number;
  nowMs?: () => number; }): Promise<ChatCallResult> { const fetchImpl = input.fetchImpl ?? fetch; const nowMs = input.nowMs ?? Date.now;
  const timeoutMs = input.timeoutMs ?? CHAT_TIMEOUT_MS; if (input.signal?.aborted) throw new ChatCancelled(); const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined; const cancel = () => controller.abort(); input.signal?.addEventListener("abort", cancel);
  try { const aborted = new Promise<ChatCallResult>((resolve, reject) => { controller.signal.addEventListener("abort", () => {
        if (input.signal?.aborted) reject(new ChatCancelled()); else resolve({ ok: false, kind: "timeout", retryAfterSeconds: null }); }, { once: true }); });
    timer = setTimeout(cancel, timeoutMs); return await Promise.race([aborted, requestChat(fetchImpl, input.body, controller.signal, nowMs)]); } catch (error) {
    if (error instanceof ChatCancelled || input.signal?.aborted) throw new ChatCancelled();
    return { ok: false, kind: "network", retryAfterSeconds: null }; } finally { clearTimeout(timer); input.signal?.removeEventListener("abort", cancel); } }

async function requestChat( fetchImpl: typeof fetch, body: ChatRequest, signal: AbortSignal, nowMs: () => number, ): Promise<ChatCallResult> {
  const response = await fetchImpl("/api/chat", { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body), signal, });
  const payload: unknown = await response.json().catch(() => null); if (response.status === 200) { const parsed = parseChatSuccess(payload);
    return parsed.ok ? parsed : { ok: false, kind: "unavailable", retryAfterSeconds: null }; }
  const kind = chatFailureCode(payload) ?? classifyChatStatus(response.status);
  const retryAfterSeconds = kind === "rate_limit" ? parseRetryAfterSeconds(response.headers.get("Retry-After"), nowMs()) : null; return { ok: false, kind, retryAfterSeconds }; }
