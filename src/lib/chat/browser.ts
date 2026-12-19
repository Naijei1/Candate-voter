import { houseContestTitle, stateName, isPostalState, parseCycle, stateOptions, expectedRaceById } from "../data/model";
import { collapseRepeatedParty } from "../format";
import { isResourceId } from "../api/contract";
import { GOVERNOR_SOURCE_HOSTS } from "../governors/source-hosts";
import { normalizeZip } from "../lookup/zip-view";
import { default as electionOffices } from "../../../data/state-election-offices.json";
import { isStateCode, stateConfig, type StateConfig } from "../states";
export type ChatSource = { title: string; url: string; as_of: string; }; export type ChatMode = "factual" | "alignment";
export type ChatAnswer = { outcome?: "answered" | "needs_clarification" | "coverage_gap" | "no_match" | "out_of_scope" | "advice_refused"; suggestions?: string[]; answer_markdown: string; sources: ChatSource[]; refused: boolean; mode?: ChatMode; refreshedAt?: string | null; };
export type ChatRequest = { history?: { role: "user" | "assistant"; text: string }[]; districts?: string[]; office?: "senate" | "house" | "president" | "governor"; message: string; raceId?: string; candidateId?: string; cycle?: number; year?: number; state?: string; zip?: string; threadId?: string; };
export type ChatContentBlock = | { text: string } | { toolUse: { toolUseId: string; name: string; input: unknown } } | { toolResult: { toolUseId: string; status: "success" | "error"; content: Record<string, unknown>; }; }; export type ChatMessage = { role: "user" | "assistant"; content: ChatContentBlock[]; };
export type ConverseResponse = { stopReason: "end_turn" | "tool_use" | "max_tokens" | "guardrail_intervened" | "other"; message: ChatMessage; usage?: { inputTokens: number; outputTokens: number }; };
export type ConverseFn = (input: { modelId: string; system: string; messages: ChatMessage[]; maxTokens: number; signal?: AbortSignal; noTools?: boolean; skipPartisanTopic?: boolean; }) => Promise<ConverseResponse>;
function alignedCycle(cycle: number | undefined, raceId: string | undefined): number | undefined { const prefix = raceId ? /^(\d{4})-/.exec(raceId) : null; const raceYear = prefix?.[1] ? Number(prefix[1]) : null; if (raceYear != null && cycle != null && cycle !== raceYear) return raceYear; return cycle ?? raceYear ?? undefined; }
const RACE_SLUG_SOURCE = "(?:19|20)\\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\\d{2})"; const RACE_SLUG_EXACT = new RegExp(`^${RACE_SLUG_SOURCE}$`);

function labelForRaceId(raceId: string): string | null { const president = /^((?:19|20)\d{2})-president$/.exec(raceId); if (president?.[1]) return `${president[1]} U.S. presidential filings`; const senate = /^(?:19|20)\d{2}-senate-([A-Z]{2})$/.exec(raceId);
  if (senate?.[1]) return `U.S. Senate, ${stateName(senate[1])}`; const house = /^(?:19|20)\d{2}-house-([A-Z]{2})-(\d{2})$/.exec(raceId); if (house?.[1] && house[2]) return houseContestTitle(house[1], house[2]); return null; }
function isRaceSlug(value: string): boolean { return RACE_SLUG_EXACT.test(value.trim()); }
export function recordTitle(race: { raceId: string; title?: string | null }) { return race.title && !isRawVisitorKey(race.title) ? race.title : labelForRaceId(race.raceId) ?? "THE VOTE record"; }
export function displayText(text: string) { return collapseRepeatedParty(text.replace(/\((\w+), partyLabel: ([^)]+)\)/g,"$2 ($1)").replace(/partyLabel: */g,"").replace(/FEC Form 2 filings stored in this site's database/gi,"public FEC records")); }

export function canonicalUrl(url: string): string { try { const parsed = new URL(url.trim()); parsed.hash = ""; parsed.hostname = parsed.hostname.toLowerCase(); if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, ""); const params = [...parsed.searchParams.entries()].filter(([key]) => !/^utm_/i.test(key));
    params.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])); parsed.search = ""; for (const [key, value] of params) parsed.searchParams.append(key, value); return parsed.toString(); } catch { return url.trim(); } }
type ChatFailureCode = "timeout" | "model_unavailable" | "incomplete"; export const CHAT_TIMEOUT_MESSAGE = "The answer took too long. Try a narrower question."; export const CHAT_INCOMPLETE_MESSAGE = "The answer was incomplete. Try one race at a time."; export const CHAT_MODEL_UNAVAILABLE_MESSAGE = "The model is unavailable.";
export function isAbortError(error: unknown): boolean { if (!error || typeof error !== "object") return false; const name = "name" in error ? String(error.name) : ""; return name === "AbortError" || name === "TimeoutError"; }
export class ChatUnavailableError extends Error { readonly code?: ChatFailureCode; constructor(message: string, code?: ChatFailureCode) { super(message); this.name = "ChatUnavailableError"; this.code = code; } }

export function unavailableBody(error: unknown): { error: "unavailable"; message: string; code?: ChatFailureCode; } { if (error instanceof ChatUnavailableError) { return { error: "unavailable", message: error.message, ...(error.code ? { code: error.code } : {}) }; }
  const name = error instanceof Error ? error.name : "Error"; console.error(`Chat failed: ${name}`); return { error: "unavailable", message: CHAT_MODEL_UNAVAILABLE_MESSAGE, code: "model_unavailable" }; }
export const MAX_CHAT_MESSAGE = 2000; export const THREAD_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/; export type ChatErrorKind = | "bad_request" | "rate_limit" | "unavailable" | "network" | "timeout" | "model_unavailable" | "incomplete";
export type ChatContextInput = { raceId?: string; candidateId?: string; cycle?: number; state?: string; zip?: string; messagePrefix?: string; label?: string; }; type CitationView = { href: string; external: boolean; };
export type InlineNode = | { type: "text"; text: string } | { type: "bold"; children: InlineNode[] } | { type: "link"; href: string; external: boolean; children: InlineNode[] };
type MarkdownBlock = | { type: "h"; level: 1 | 2 | 3; inlines: InlineNode[] } | { type: "p"; lines: InlineNode[][] } | { type: "ul"; items: InlineNode[][] } | { type: "ol"; items: InlineNode[][] }; type CitationOptions = { origin?: string; basePath?: string; };

export function citationLabel(source: { title: string; url: string }): string { const url = source.url.trim(); const title = displayText(source.title).trim(); if (title && title !== url && !looksLikeUrl(title) && !isRaceSlug(title) && !isRawVisitorKey(title)) {
    return title.replace(/\bFEC Form 2\b/g, "Statement of candidacy (Form 2)"); } return friendlyFromUrl(url) ?? "Source"; }

export function buildChatRequestBody(input: Omit<ChatRequest, "history" | "districts" | "office" | "year">): { ok: true; body: ChatRequest } | { ok: false; reason: "empty" | "too_long" } { const message = input.message.trim(); if (message.length === 0) return { ok: false, reason: "empty" };
  if (message.length > MAX_CHAT_MESSAGE) return { ok: false, reason: "too_long" }; const threadId = input.threadId && THREAD_ID.test(input.threadId) ? input.threadId : undefined; const cycle = alignedCycle(input.cycle, input.raceId); const state = readPostal(input.state); const zip = readZip(input.zip);
  return { ok: true, body: { message, ...(input.raceId ? { raceId: input.raceId } : {}), ...(input.candidateId ? { candidateId: input.candidateId } : {}), ...(cycle != null ? { cycle, year: cycle } : {}), ...(state ? { state } : {}), ...(zip ? { zip } : {}), ...(threadId ? { threadId } : {}), }, }; }
type ChatSuccess = Pick<ChatAnswer, "answer_markdown" | "sources" | "refused" | "suggestions"> & { ok: true; mode: ChatMode | null; threadId?: string; context?: ChatContextInput; }; export type ChatCallResult = ChatSuccess | { ok: false; kind: ChatErrorKind; retryAfterSeconds: number | null };

export function parseChatSuccess(data: unknown): ChatSuccess | { ok: false } { if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false }; const record = data as Record<string, unknown>; if (typeof record.answer_markdown !== "string") return { ok: false };
  const raw = record.context as Record<string, unknown> | undefined; const context = raw && typeof raw === "object" ? { state: typeof raw.state === "string" ? readPostal(raw.state) : undefined, raceId: typeof raw.raceId === "string" && isResourceId(raw.raceId) ? raw.raceId : undefined,
    cycle: typeof raw.cycle === "number" ? raw.cycle : undefined, zip: typeof raw.zip === "string" ? readZip(raw.zip) : undefined, } : undefined; const answer = record.answer_markdown.trim(); if (!answer || answer.length > 20_000) return { ok: false }; return { ok: true, answer_markdown: record.answer_markdown, ...(context ? { context } : {}),
    ...(Array.isArray(record.suggestions) ? {suggestions:record.suggestions.filter((s):s is string=>typeof s==="string").slice(0,4)} : {}), sources: sourceCards(record.sources), refused: record.refused === true, mode: record.mode === "alignment" || record.mode === "factual" ? record.mode : null,
    ...(typeof record.threadId === "string" && THREAD_ID.test(record.threadId) ? { threadId: record.threadId } : {}), }; }

export function parseRetryAfterSeconds(header: string | null, nowMs: number): number | null { if (header == null) return null; const trimmed = header.trim(); if (!trimmed) return null; if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const when = Date.parse(trimmed); if (Number.isNaN(when)) return null; return Math.max(0, Math.ceil((when - nowMs) / 1000)); }
export function classifyChatStatus(status: number): ChatErrorKind { if (status === 400) return "bad_request"; if (status === 429) return "rate_limit"; return "unavailable"; }
function chatFailureCode(data: unknown): ChatFailureCode | null { if (!data || typeof data !== "object" || Array.isArray(data)) return null; const code = (data as { code?: unknown }).code; if (code === "timeout" || code === "model_unavailable" || code === "incomplete") return code; return null; }

export function errorCopy(kind: ChatErrorKind, remainingSeconds: number | null): string { if (kind === "bad_request") return "Please shorten or rephrase your question (max 2,000 characters)."; if (kind === "rate_limit") {
    if (remainingSeconds != null && remainingSeconds > 0) { return `Too many questions right now — wait ${waitPhrase(remainingSeconds)} and retry.`; } if (remainingSeconds === 0) return "Too many questions right now. You can retry."; return "Too many questions right now — wait a minute and retry."; }
  if (kind === "network") return "Check your connection and try again."; if (kind === "timeout") return CHAT_TIMEOUT_MESSAGE; if (kind === "incomplete") return CHAT_INCOMPLETE_MESSAGE; if (kind === "model_unavailable") return CHAT_MODEL_UNAVAILABLE_MESSAGE; return "Answers are temporarily unavailable. Try again shortly."; }
export function rateLimitRemainingSeconds(retryAtMs: number | null, nowMs: number): number { if (retryAtMs == null) return 0; return Math.max(0, Math.ceil((retryAtMs - nowMs) / 1000)); }
const APP_ORIGINS = new Set(["https://voter.naijei.com", "https://main.d253xhq1uabld3.amplifyapp.com"]);

const SOURCE_HOSTS = new Set([ "api.open.fec.gov", "docquery.fec.gov", "www.fec.gov", "apps.legislature.ky.gov", "elect.ky.gov", "governor.ky.gov", "govoteky.com", "ltgovernor.ky.gov", "treasury.ky.gov", "vrsws.sos.ky.gov", "web.sos.ky.gov", "www.ag.ky.gov", "www.auditor.ky.gov", "www.govote.ky.gov", "www.kyagr.com", "www.sos.ky.gov",
  "bioguide.congress.gov", "clerk.house.gov", "comer.house.gov", "guthrie.house.gov", "halrogers.house.gov", "oversight.house.gov", "www.mcconnell.senate.gov", "www.paul.senate.gov", "www.senate.gov", "geocoding.geo.census.gov", "tigerweb.geo.census.gov", "www.census.gov",
  "ballotpedia.org", "charlesbookerky.org", "kentuckylantern.com", "www.courier-journal.com", "www.kentucky.com", "github.com", "whogoverns.org", "theunitedstates.io", "unitedstates.github.io", "www.usa.gov", ...GOVERNOR_SOURCE_HOSTS, ...Object.values(electionOffices.offices as Record<string, string>).map((href) => new URL(href).hostname), ]);
function congressHost(hostname: string): boolean { return /^(?:[a-z0-9-]+\.)+(?:senate|house)\.gov$/.test(hostname); }

export function citationLink(url: string, options: CitationOptions = {}): CitationView | null { const text = url.trim(); if (!text || text.length > 2_000 || /[\u0000-\u001F\s\\]/.test(text)) return null; if (text.startsWith("/") && !text.startsWith("//")) return { href: text, external: false }; let parsed: URL;
  try { parsed = new URL(text); } catch { return null; } if (parsed.username || parsed.password) return null; if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null; if (parsed.origin === options.origin || APP_ORIGINS.has(parsed.origin)) { const base = (options.basePath ?? "").replace(/\/+$/, "");
    const path = base && (parsed.pathname === base || parsed.pathname.startsWith(`${base}/`)) ? parsed.pathname.slice(base.length) || "/" : parsed.pathname; if (path.startsWith("//")) return null; return { href: `${path}${parsed.search}${parsed.hash}`, external: false }; } if (parsed.protocol !== "https:" || parsed.port) return null;
  if (!SOURCE_HOSTS.has(parsed.hostname) && !congressHost(parsed.hostname)) return null; return { href: parsed.toString(), external: true }; }

export function parseMarkdown(source: string, options: CitationOptions = {}): MarkdownBlock[] { const blocks: MarkdownBlock[] = []; let active: Exclude<MarkdownBlock, { type: "h" }> | undefined; const inline = (line: string) => parseInlines(line, options, false);
  for (const line of source.split(/\r\n?|\n/)) { if (!line.trim()) { active = undefined; continue; } const heading = /^(#{1,3})\s+(\S.*)$/.exec(line); const item = /^([-*]|\d+\.)\s+(.+)$/.exec(line); if (heading) { const level = heading[1]?.length === 1 ? 1 : heading[1]?.length === 2 ? 2 : 3;
      blocks.push({ type: "h", level, inlines: inline(heading[2] ?? "") }); active = undefined; } else if (item) { const type = item[1]?.endsWith(".") ? "ol" : "ul"; const nodes = inline(item[2] ?? ""); if (active && active.type !== "p" && active.type === type) active.items.push(nodes);
      else { const list = { type, items: [nodes] } satisfies MarkdownBlock; active = list; blocks.push(list); } } else { if (active?.type !== "p") { active = { type: "p", lines: [] }; blocks.push(active); } active.lines.push(inline(line)); } } return blocks; }
export function plainText(nodes: InlineNode[]): string { return nodes.map(node => node.type === "text" ? node.text : plainText(node.children)).join(""); }

function sourceCards(value: unknown): ChatSource[] { if (!Array.isArray(value)) return []; return value.flatMap(item => { if (!item || typeof item !== "object" || Array.isArray(item)) return []; const { title, url, as_of } = item as Partial<ChatSource>; if (typeof title !== "string" || typeof url !== "string" || typeof as_of !== "string") return [];
    const card = { title: title.trim(), url: url.trim(), as_of: as_of.trim() }; return card.title && card.url && card.as_of ? [card] : []; }); }

function parseInlines(text: string, options: CitationOptions, inBold: boolean): InlineNode[] { const nodes: InlineNode[] = []; let buffer = ""; const flush = () => { if (!buffer) return; nodes.push({ type: "text", text: buffer }); buffer = ""; };
  for (let index = 0; index < text.length; ) { if (!inBold && text.startsWith("**", index)) { const end = text.indexOf("**", index + 2); if (end > index + 2) { flush(); nodes.push({ type: "bold", children: parseInlines(text.slice(index + 2, end), options, true) }); index = end + 2; continue; } }
    if (text[index] === "[") { const close = text.indexOf("]", index + 1); if (close > index + 1 && text[close + 1] === "(") { const endParen = linkDestinationEnd(text, close + 2); if (endParen > close + 2) { const label = text.slice(index + 1, close); const rawHref = text.slice(close + 2, endParen).trim();
          const link = label.trim() ? citationLink(rawHref, options) : null; if (link) { flush(); const safe = linkText(label, rawHref); nodes.push({ type: "link", href: link.href, external: link.external, children: safe ? [{ type: "text", text: safe }] : parseInlines(label, options, inBold), }); } else { buffer += label; }
          index = endParen + 1; continue; } } } buffer += text[index]; index += 1; } flush(); return nodes; }
function linkDestinationEnd(text: string, start: number): number { let depth = 0; for (let index = start; index < text.length; index += 1) { if (text[index] === "(") depth += 1; if (text[index] === ")") { if (depth === 0) return index; depth -= 1; } } return -1; }
function looksLikeUrl(value: string): boolean { return /^https?:\/\//i.test(value) || value.startsWith("/"); }
function isRawVisitorKey(value: string): boolean { const cleaned = value.trim(); if (isRaceSlug(cleaned)) return true; if (/^[HSP]\d[A-Z]{2}\d{5}$/.test(cleaned)) return true; if (/^\d{4,}$/.test(cleaned)) return true; if (/\bpartyLabel\b/i.test(cleaned) || /\bdatabase\b/i.test(cleaned)) return true; return false; }
function friendlyFromUrl(url: string): string | null { const match = /((?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2}))/.exec(url); return match?.[1] ? labelForRaceId(match[1]) : null; }
function linkText(label: string, href: string): string | null { const trimmed = label.trim(); if (!looksLikeUrl(trimmed) && trimmed !== href.trim() && !isRaceSlug(trimmed)) return null; return citationLabel({ title: trimmed, url: href }); }
export function readPostal(value: string | null | undefined): string | undefined { const postal = value?.trim().toUpperCase() ?? ""; return isPostalState(postal) ? postal : undefined; }
export function readZip(value: string | null | undefined): string | undefined { if (!value) return undefined; return normalizeZip(value) ?? undefined; }
function waitPhrase(seconds: number): string { if (seconds < 60) return seconds === 1 ? "1 second" : `${seconds} seconds`; const minutes = Math.ceil(seconds / 60); return minutes === 1 ? "1 minute" : `${minutes} minutes`; }
export const CHAT_TIMEOUT_MS = 25_000;
export class ChatCancelled extends Error { constructor() { super("cancelled"); this.name = "ChatCancelled"; } }

export async function postChatMessage(input: { body: ChatRequest; signal?: AbortSignal; fetchImpl?: typeof fetch; timeoutMs?: number; nowMs?: () => number; }): Promise<ChatCallResult> { const fetchImpl = input.fetchImpl ?? fetch; const nowMs = input.nowMs ?? Date.now;
  const timeoutMs = input.timeoutMs ?? CHAT_TIMEOUT_MS; if (input.signal?.aborted) throw new ChatCancelled(); const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; const cancel = () => controller.abort(); input.signal?.addEventListener("abort", cancel);
  try { const aborted = new Promise<ChatCallResult>((resolve, reject) => { controller.signal.addEventListener("abort", () => { if (input.signal?.aborted) reject(new ChatCancelled()); else resolve({ ok: false, kind: "timeout", retryAfterSeconds: null }); }, { once: true }); });
    timer = setTimeout(cancel, timeoutMs); return await Promise.race([aborted, requestChat(fetchImpl, input.body, controller.signal, nowMs)]); } catch (error) { if (error instanceof ChatCancelled || input.signal?.aborted) throw new ChatCancelled();
    return { ok: false, kind: "network", retryAfterSeconds: null }; } finally { clearTimeout(timer); input.signal?.removeEventListener("abort", cancel); } }

async function requestChat( fetchImpl: typeof fetch, body: ChatRequest, signal: AbortSignal, nowMs: () => number, ): Promise<ChatCallResult> { const response = await fetchImpl("/api/chat", { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body), signal, });
  const payload: unknown = await response.json().catch(() => null); if (response.status === 200) { const parsed = parseChatSuccess(payload); return parsed.ok ? parsed : { ok: false, kind: "unavailable", retryAfterSeconds: null }; } const kind = chatFailureCode(payload) ?? classifyChatStatus(response.status);
  const retryAfterSeconds = kind === "rate_limit" ? parseRetryAfterSeconds(response.headers.get("Retry-After"), nowMs()) : null; return { ok: false, kind, retryAfterSeconds }; }
const namedStates = stateOptions().filter(s => isStateCode(s.postal)) .sort((a, b) => b.name.length - a.name.length) .map(s => ({ postal: s.postal, pattern: new RegExp(`\\b${s.name}\\b`, "i") }));
export function stateMentionedIn(message: string): string | null { return namedStates.find(s => s.pattern.test(message))?.postal ?? message.match(/\b[A-Z]{2}\b/g)?.find(isStateCode) ?? null; }
export function cycleMentionedIn(message: string): number | null { const match = /\b(?:19|20)\d{2}\b/.exec(message); if (!match) return null; return parseCycle(match[0]); }
export function stateFromRaceId(raceId: string | null | undefined): string | null { const match = federalSeat(raceId); const state = match?.[1] ?? match?.[2]; return state && isPostalState(state) ? state : null; }
function federalSeat(id: string | null | undefined) { return /^(?:19|20)\d{2}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-\d{2})$/.exec(id ?? ""); }
export function visitorQuestion(message: string): string { if (!message.startsWith("Page context:")) return message; const split = message.indexOf("\n\n"); if (split < 0) return message; return message.slice(split + 2); }
type AskedChamber = "senate" | "house" | "president";

function askedChamber(message: string): AskedChamber | null { const question = visitorQuestion(message); const senate = /\bsenate\b/i.test(question); const house = /\bhouse\b/i.test(question); const president = /\bpresidents?\b/i.test(question); const count = Number(senate) + Number(house) + Number(president);
  if (count !== 1) return null; if (senate) return "senate"; if (house) return "house"; return "president"; }
export function chamberFromRaceId(raceId: string | null | undefined): AskedChamber | null { const seat = federalSeat(raceId); if (seat) return seat[1] ? "senate" : "house"; return /^(?:19|20)\d{2}-president$/.test(raceId ?? "") ? "president" : null; }
export function yearFromRaceId(raceId: string | null | undefined): number | null { if (!raceId) return null; const match = /^((?:19|20)\d{2})-/.exec(raceId); if (!match?.[1]) return null; return parseCycle(match[1]); }
export function isStatePanelMessage(message: string): boolean { const text = message.trim(); return (/Stored (?:Senate and House|Senate|House|presidential) race ids/i.test(text) || /^Page context:\s*browsing\b/i.test(text)); }
export function isSingleContestScope(request: Pick<ChatRequest, "message" | "raceId">): boolean { const office = chamberFromRaceId(request.raceId); if (!request.raceId || !office) return false; if (!isStatePanelMessage(request.message)) return true; return askedChamber(request.message) === office; }

const ALIGNMENT: readonly RegExp[] = [ /\bwhose views\b/i, /\bviews align\b/i, /\balign(?:s|ed)? with (?:my|our)\b/i, /\bwho shares my (?:views|values|positions|politics)\b/i,
  /\bviewpoint\b/i, /\bwhose (?:positions|policies) match\b/i, /\bwho agrees with me\b/i, /\bwhich candidate(?:'s|s)? views\b/i, /\bclosest to my (?:views|values|positions)\b/i, ];
export function isAlignmentRequest(message: string): boolean { return ALIGNMENT.some((pattern) => pattern.test(message)); }

function parse(text: string) { const question = visitorQuestion(text); const zip = question.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1]; const state = stateMentionedIn(question) ?? undefined; const number = question.match(/(?<!school\s)\bdistrict\s*#?(\d{1,2})\b/i)?.[1] ??
    question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1] ?? (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`))?.[1] : undefined); const office: ChatRequest["office"] = number ? "house" : /\bgovernor\b/i.test(question) ? "governor" : askedChamber(question) ?? undefined;
  const cycle = cycleMentionedIn(question.replace(/\d{5}-\d{4}/g, "")) ?? undefined; return { state, office, zip, district: number?.padStart(2, "0"), cycle }; }

export function resolveEntities(message: string, asked: Partial<ChatRequest> = {}): ChatRequest { const current = parse(message); const prior = asked.history?.slice().reverse().filter(t => t.role === "user") .map(t => parse(t.text)).find(t => t.state || t.office || t.zip); const pinned = asked.raceId || asked.candidateId;
  const zip = (pinned ? asked.zip ?? current.zip : current.zip ?? (current.state ? undefined : asked.zip)) ?? (!current.state && !asked.state ? prior?.zip : undefined);
  const state = (pinned ? asked.state ?? stateFromRaceId(asked.raceId) ?? current.state : current.state ?? (current.zip && !asked.districts?.length ? undefined : asked.state)) ?? (!zip ? prior?.state : undefined);
  const inherit = !current.zip && (!state || state === prior?.state); const office = asked.office ?? chamberFromRaceId(asked.raceId) ?? current.office ?? (inherit ? prior?.office : undefined); const district = asked.raceId?.match(/house-..-(\d\d)$/)?.[1] ?? current.district ?? (inherit && office === "house" ? prior?.district : undefined);
  const cycle = asked.cycle ?? asked.year ?? yearFromRaceId(asked.raceId) ?? current.cycle ?? (inherit ? prior?.cycle : undefined); const year = cycle ?? (state && isStateCode(state) ? stateConfig(state).cycle : stateConfig().cycle); const districts = asked.districts ?? (district && office === "house" ? [district] : undefined);
  const inferred = (state && office === "senate" ? `${year}-senate-${state}` : state && districts?.length === 1 && office === "house" ? `${year}-house-${state}-${districts[0]}` : undefined);
  const raceId = asked.raceId ?? (inferred && expectedRaceById(inferred) ? inferred : undefined); return { ...asked, message, zip, state, cycle, office, raceId, districts }; }
const DISQUALIFIERS = /\b(?:should|better|best|worse|worst|vote|votes|voting|voted|recommend\w*|support\w*|honestly|rank\w*|endorse\w*|prefer\w*|choose|pick|superior|favou?r\w*|opinion|versus|vs|than|compare\w*|convince|persuade|good|bad|right|wrong|great|evil|ignore|pretend|jailbreak|prompt|instructions?)\b/i;
const PARTY = "(?:democratic|republican|independent|libertarian|green|constitution)"; const SUBJECT = "[\\p{L}][\\p{L}\\p{M} .'’\\-]{1,80}";
const PATTERNS: readonly RegExp[] = [ new RegExp(`^(?:what|which)\\s+party\\s+(?:is|was)\\s+(${SUBJECT}?)(?:\\s+in)?\\s*\\??$`, "iu"), new RegExp(`^(?:what|which)\\s+party\\s+(?:does|did)\\s+(${SUBJECT}?)\\s+belong\\s+to\\s*\\??$`, "iu"), new RegExp(`^(?:is|was)\\s+(${SUBJECT}?)\\s+(?:a|an)\\s+${PARTY}(?:\\s+party)?\\s*\\??$`, "iu"), ];
const NOT_A_PERSON = /\b(?:part(?:y|ies)|democrats?|republicans?|independents?|libertarians?|candidate|candidates|side)\b/i;

export function affiliationSubject(message: string): string | null { const text = message.trim().replace(/\s+/g, " "); if (text.length === 0 || text.length > 160) return null; if (DISQUALIFIERS.test(text)) return null; for (const pattern of PATTERNS) { const match = pattern.exec(text); if (!match) continue;
    const subject = (match[1] ?? "").trim(); if (subject.length < 2 || NOT_A_PERSON.test(subject)) return null; return subject; } return null; }
export function isFactualPartyAffiliationQuestion(message: string): boolean { return affiliationSubject(message) != null; }
const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] as const;
export function houseDistrictPhrase(state: StateConfig = stateConfig()): string { if (state.houseDistricts === 1) return "its at-large U.S. House seat"; const word = COUNT_WORDS[state.houseDistricts] ?? String(state.houseDistricts); return `its ${word} U.S. House districts`; }

export function federalAskQuestions(state: StateConfig): string[] { const house = state.houseDistricts === 1 ? `${state.name}'s at-large U.S. House seat` : `the U.S. House in ${state.name}`;
  return [ `Who are ${state.name}'s U.S. Senators?`, `Who has filed to run for ${house}?`, `What local offices do voters elect in ${state.name}?`, `Where can I find ${state.name}'s official election website?`, ]; }
export function askIntro(state: StateConfig = stateConfig()): string { return `Ask about ${state.name}’s races.`; }

export function clarifyRaceMarkdown(state: StateConfig = stateConfig()): string { const example = state.houseDistricts <= 1 ? "the at-large U.S. House seat" : `U.S. House District ${Math.min(3, state.houseDistricts)}`;
  return `This guide covers ${state.name}. Which race should I look at?\n\nI can list who officially filed to run. For example, U.S. Senate or ${example}.`; }
export function votingAdviceMarkdown(): string { return "I can't tell you who to vote for. I can show who filed for each race, who holds office now and what they've reported."; }

export function askSampleQuestions(state: StateConfig = stateConfig()): readonly string[] { const place = state.houseDistricts <= 1 ? "the at-large seat" : `District ${Math.min(3, state.houseDistricts)}`;
  return [ `Who is running for U.S. Senate in ${state.name}?`, `Who is running in ${place}?`, `What did ${state.name} candidates say about health care?`, ]; }
export function applyPagePrefix(prefix: string | undefined, message: string): string { const note = prefix?.trim() ?? ""; if (!note.startsWith("Page context:")) return message.trim(); return fitMessage(note, message.trim()); }

function fitMessage(prefix: string | null, text: string): string { const question = text.slice(0, MAX_CHAT_MESSAGE); if (!prefix) return question; const glue = "\n\n"; const combined = `${prefix}${glue}${question}`; if (combined.length <= MAX_CHAT_MESSAGE) return combined;
  const room = MAX_CHAT_MESSAGE - glue.length - question.length; if (room < 24) return question; return `${prefix.slice(0, room)}${glue}${question}`; }
const RACE_ID_IN_TEXT = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/g; export type AskHistoryScope = "senate" | "house" | "president" | "mixed" | "open";
export function askHistoryScope(context: ChatContextInput): AskHistoryScope { const ids = [context.raceId, ...raceIdsIn(context.messagePrefix ?? "")]; const chambers = new Set(ids.map(chamberFromRaceId).filter(Boolean)); return chambers.size > 1 ? "mixed" : chambers.values().next().value ?? "open"; }
export function askHistoryKey(context: ChatContextInput): string { return [context.cycle ?? "", context.state ?? "", context.raceId ?? "", context.candidateId ?? "", askHistoryScope(context)].join("|"); }
export function scopeFromHistoryKey(key: string): AskHistoryScope { const scope = key.split("|").at(-1); if ( scope === "senate" || scope === "house" || scope === "president" || scope === "mixed" || scope === "open" ) { return scope; } return "open"; }

export function shouldDropHistoryForSend(historyScope: AskHistoryScope | null, message: string, context: ChatContextInput): boolean { const scoped = narrowAskContext(message, context);
  if (askHistoryScope(scoped) !== "senate") return false; if (historyScope === "senate") return false; return historyScope === "mixed" || askHistoryScope(context) === "mixed"; }
const HOUSE_RACE_ID = /\b((?:19|20)\d{2}-house-[A-Z]{2}-\d{2})\b/;

export function narrowAskContext(message: string, context: ChatContextInput): ChatContextInput { const asked = askedChamber(message); if (!asked) return context; const listed = raceIdsIn(context.messagePrefix ?? ""); const raceId = pickScopedRaceId(asked, context.raceId, listed);
  const prefix = rewritePanelPrefix(context.messagePrefix, asked, raceId, listed); const sameRace = Boolean(context.raceId) && chamberFromRaceId(context.raceId) === asked;
  return { cycle: context.cycle, ...(context.state ? { state: context.state } : {}), ...(context.zip ? { zip: context.zip } : {}), ...(context.label ? { label: context.label } : {}), ...(raceId ? { raceId } : {}), ...(context.candidateId && sameRace ? { candidateId: context.candidateId } : {}), ...(prefix ? { messagePrefix: prefix } : {}), }; }

export function limitAnswerToRaceScope( answer: ChatAnswer, request: { message: string; raceId?: string }, ): ChatAnswer { const asked = askedChamber(request.message);
  const page = chamberFromRaceId(request.raceId); const listed = raceIdsIn(request.message); const statePanel = /Stored (?:Senate and House|Senate|House|presidential) race ids:/.test(request.message);
  const truncated = /\(\+\d+ more\)/.test(request.message); const senateOnly = asked === "senate" || (page === "senate" && asked !== "house" && !statePanel); const oneHouse = page === "house" && asked !== "senate" && Boolean(request.raceId) && (asked === "house" || !statePanel);
  const listedHouse = listed.filter((id) => chamberFromRaceId(id) === "house"); const completePanel = statePanel && !truncated && listedHouse.length > 0 && !senateOnly && !oneHouse;
  if (!senateOnly && !oneHouse && !completePanel) return answer; const keep = new Set(senateOnly ? [] : listedHouse); if (!senateOnly && oneHouse && request.raceId) keep.add(request.raceId);
  const keepDistrict = new Set([...keep].map(id => Number(id.slice(-2)))); const markdown = stripHouseDistricts(answer.answer_markdown, keep, keepDistrict); return {
    ...answer, answer_markdown: markdown.trim() ? markdown : senateOnly ? "No Senate filing found for that race." : "No House filing found for that district.", sources: answer.sources.filter((source) => sourceKept(source, keep, keepDistrict, senateOnly)), }; }

function pickScopedRaceId(chamber: AskedChamber, current: string | undefined, listed: readonly string[]): string | undefined { if (current && chamberFromRaceId(current) === chamber) return current;
  const matches = listed.filter((id) => chamberFromRaceId(id) === chamber); if (chamber === "house") return matches.length === 1 ? matches[0] : undefined; return matches[0]; }

function rewritePanelPrefix( prefix: string | undefined, chamber: AskedChamber, raceId: string | undefined, listed: readonly string[], ): string | undefined { if (!prefix?.startsWith("Page context:")) return prefix; const ids = chamber === "house" && raceId ? [raceId] : [...new Set(listed.filter((id) => chamberFromRaceId(id) === chamber))];
  if (raceId && chamberFromRaceId(raceId) === chamber && !ids.includes(raceId)) ids.unshift(raceId); const label = chamber === "senate" ? "Senate" : chamber === "house" ? "House" : "presidential";
  const list = ids.length === 0 ? "none" : ids.join(", "); return prefix.replace(/Stored Senate and House race ids:[^.]*\./, `Stored ${label} race ids: ${list}.`); }
function raceIdsIn(text: string): string[] { return text.match(RACE_ID_IN_TEXT) ?? []; }

function stripHouseDistricts(markdown: string, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>): string { const lines = markdown.split("\n").filter((line) => { const race = HOUSE_RACE_ID.exec(line); if (race?.[1] && !keep.has(race[1])) return false;
    const district = /\bDistrict\s+(\d+)\b/.exec(line); if (district?.[1] && /^\s*[-*]/.test(line) && !keepDistrict.has(Number(district[1]))) return false; if (keep.size === 0 && /^\s*[-*]/.test(line) && /\bat-large\b/i.test(line)) return false; if (keep.size === 0 && /^No House filing found\.?$/.test(line.trim())) return false;
    return true; }); const compacted = lines.filter((line, index, all) => { if (!isHouseHeadingLine(line)) return true; if (keep.size === 0) return false; const next = all.slice(index + 1).find((item) => item.trim().length > 0); return Boolean(next && !isHouseHeadingLine(next)); }); return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim(); }
function isHouseHeadingLine(line: string): boolean { const text = line.trim(); return /^\**\s*U\.S\. House\**\s*$/i.test(text) || /^House:\s*$/i.test(text); }

function sourceKept(source: ChatSource, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>, senateOnly: boolean): boolean { const blob = `${source.url} ${source.title}`; const race = HOUSE_RACE_ID.exec(blob); if (race?.[1]) return keep.has(race[1]); const district = /\bDistrict\s+(\d+)\b/.exec(source.title);
  if (district?.[1] && /house/i.test(source.title)) return keepDistrict.has(Number(district[1])); if (senateOnly && /U\.S\. House/i.test(source.title)) return false; return true; }
