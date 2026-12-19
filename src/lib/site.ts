import { type Metadata } from "next";
import { type IconName } from "@/components/ui/Icon";
import { default as inventory } from "../../data/state-news-sources.json";
import stateFacts from "../data/state-facts.json";

export function delay(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

export function remainingMs(context: {
  getRemainingTimeInMillis?: () => number;
} | undefined, fallback: number): number {
  const reported = context?.getRemainingTimeInMillis?.();
  if (typeof reported === "number") return reported;
  return fallback;
}

export async function retry<T>(run: () => Promise<T>, { tries, backoff, sleep = delay }: {
  tries: number;
  backoff: (attempt: number, error: unknown) => number | null;
  sleep?: (ms: number) => Promise<void>;
}): Promise<T> {
  if (!Number.isInteger(tries) || tries < 1) throw new RangeError("Invalid attempt count");
  for (let attempt = 1;; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= tries) throw error;
      const wait = backoff(attempt, error);
      if (wait === null) throw error;
      await sleep(wait);
    }
  }
}

export function timeUntil(deadlineMs: number | undefined): number | null {
  if (deadlineMs == null) return null;
  return deadlineMs - Date.now();
}

export function numberFromEnv(value: string | undefined): number | undefined {
  if (!value?.trim()) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.floor(parsed);
}

export function envText(value: string | undefined): string {
  return value?.trim() ?? "";
}

export function raceTitle(raceId: string): string {
  if (raceId.includes("-senate-")) return "U.S. Senate";
  const district = raceId.slice(-2);
  return district === "00" ? "U.S. House At-Large" : `U.S. House District ${Number(district)}`;
}

export function money(value: number | null): string {
  if (value == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}
const WHOLE_DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function shortMoney(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 999_500) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} million`;
  if (abs >= 1_000) return WHOLE_DOLLARS.format(Math.round(value / 1_000) * 1_000);
  return WHOLE_DOLLARS.format(value);
}

export function parseMoney(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export async function readErrorDetail(response: Response): Promise<{ message: string | null; code: string | null; }> {
  try {
    const body = (await response.json()) as { message?: unknown; code?: unknown; };
    return {
      message: typeof body.message === "string" && body.message.trim() ? body.message.trim() : null,
      code: typeof body.code === "string" && body.code.trim() ? body.code.trim() : null
    };
  } catch {
    return { message: null, code: null };
  }
}

export async function errorSuffix(response: Response): Promise<string> {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { message?: unknown; };
    if (typeof parsed.message !== "string") return "";
    const message = parsed.message.replace(/\s+/g, " ").trim().slice(0, 300);
    return message ? `: ${message}` : "";
  } catch {
    return "";
  }
}
export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}
type JsonOptions = RequestInit & {
  fetchImpl?: typeof fetch;
  networkError?: (cause: unknown) => Error;
  responseError?: (response: Response) => Promise<Error>;
};

export async function fetchJson<T = unknown>(url: string | URL, {
  fetchImpl = fetch,
  networkError,
  responseError,
  ...options
}: JsonOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(url, options);
  } catch (error) {
    throw networkError ? networkError(error) : error;
  }
  if (response.ok) return response.json();
  if (responseError) throw await responseError(response);
  throw new HttpError(response.status, `HTTP ${response.status}${await errorSuffix(response)}`);
}

export function pageMeta({ path, ...metadata }: Metadata & { path: string; }): Metadata {
  return { ...metadata, alternates: { ...metadata.alternates, canonical: path } };
}

export function clean(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function plainText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&(?:quot|amp|apos|#39|#34|nbsp);/g, entity => ({
    "&quot;": '"',
    "&amp;": "&",
    "&apos;": "'",
    "&#39;": "'",
    "&#34;": '"',
    "&nbsp;": " "
  })[entity] ?? entity).replace(/\s+/g, " ").trim();
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function slug(text: string): string {
  return text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function lettersKey(name: string): string {
  return nameKey(name).replace(/[0-9]/g, "");
}

export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function httpsUrl(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function upgradeHttpUrl(value: unknown): string | null {
  const raw = text(value);
  return raw && /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, "https://") : null;
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
const SMALL = new Set(["and", "for", "of", "the", "to", "in", "on", "a", "an"]);
const KEEP = /^(PAC|PACs|LLC|USA|US|II|III|IV|KY|DC|DBA)$/i;

export function committeeTitle(name: string): string {
  return name.toLowerCase().split(/\s+/).map((word, index) => {
    if (KEEP.test(word.replace(/[.,]/g, ""))) return word.toUpperCase();
    if (index > 0 && SMALL.has(word)) return word;
    return word.replace(/^([("']?)([a-z])/, (_, lead: string, letter: string) => lead + letter.toUpperCase());
  }).join(" ").replace(/,\s*Inc\.?$/i, ", Inc.");
}

export function displayName(name: string): string {
  return name === name.toUpperCase() ? committeeTitle(name) : name;
}
const ROMAN = /^(?:i{1,3}|iv|v|vi{0,3}|ix|x{1,3})$/i;
const KEEP_UPPER = new Set(["USA", "US", "ISD", "CUSD", "FPD", "PUD", "LLC", "BOCES", "ESD", "MUD", "WCID", "NW", "NE", "SW", "SE"]);

export function governmentDisplayName(raw: string): string {
  if (raw !== raw.toUpperCase()) return raw;
  return raw.split(/(\s+)/).map(part => {
    if (!part.trim() || /\d/.test(part)) return part;
    const bare = part.replace(/[^A-Za-z]/g, "");
    if (KEEP_UPPER.has(bare) || ROMAN.test(bare) && bare.length > 1) return part;
    return part.toLowerCase().replace(/(^|[-'’/(])([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase()).replace(/^Mc([a-z])/, (_, letter: string) => `Mc${letter.toUpperCase()}`);
  }).join("").replace(/\b(Of|The|And|For|In|On|At)\b(?!$)/g, (word, _w, offset: number) => offset === 0 ? word : word.toLowerCase());
}

export function buildMetadata(title: string, canonical: string, options: Metadata = {}): Metadata {
  return { ...options, title, alternates: { ...options.alternates, canonical } };
}

export function normalizeBasePath(value: string | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") return "";
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/+$/, "");
}

export function basePathFromEnv(env?: Record<string, string | undefined>): string {
  return normalizeBasePath(env ? env.NEXT_PUBLIC_BASE_PATH : process.env.NEXT_PUBLIC_BASE_PATH);
}

export function withBasePath(path: string, env?: Record<string, string | undefined>): string {
  const base = basePathFromEnv(env);
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}
const allowedHostnames = new Set(["voter.naijei.com", "main.d253xhq1uabld3.amplifyapp.com"]);
export const cityPageviewEndpoint = "https://admin.naijei.com/api/city";
const staticPaths = new Set(["/", "/about", "/accessibility", "/account", "/admin", "/admin/brand", "/admin/checks", "/admin/corrections", "/admin/features", "/ask", "/ballot", "/candidates", "/contact", "/finance", "/finance/example", "/history", "/map", "/news", "/officeholders", "/privacy", "/sign-in", "/sources", "/states/ky", "/terms", "/updates"]);
const routeTemplates: ReadonlyArray<readonly [RegExp, string]> = [[/^\/(account|users?|alerts?)\/.+$/, "/$1/:id"], [/^\/candidates\/[^/]+$/, "/candidates/:id"], [/^\/races\/[^/]+(\/compare)?$/, "/races/:id$1"], [/^\/finance\/committees\/[^/]+$/, "/finance/committees/:id"]];

export function isGoatCounterHostname(hostname: string): boolean {
  return allowedHostnames.has(hostname);
}

export function normalizeGoatCounterPath(pathname: string, basePath = ""): string {
  const appPath = basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`)) ? pathname.slice(basePath.length) : pathname;
  const path = appPath.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  if (staticPaths.has(path)) return path;
  for (const [pattern, template] of routeTemplates) {
    if (pattern.test(path)) return path.replace(pattern, template);
  }
  return "/:unknown";
}
type CityPageviewBrowser = {
  location: Pick<Location, "hostname" | "protocol">;
  navigator: { doNotTrack?: string | null; globalPrivacyControl?: boolean; };
  doNotTrack?: string | null;
};

export function sendCityPageview(path: string, browser: CityPageviewBrowser): void {
  const { location, navigator, doNotTrack } = browser;
  if (location.protocol !== "https:" || !isGoatCounterHostname(location.hostname)) return;
  if (navigator.doNotTrack === "1" || doNotTrack === "1" || navigator.globalPrivacyControl === true) return;
  void fetch(cityPageviewEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true
  }).catch(() => {});
}
export const brand = {
  name: "THE VOTE",
  shortName: "THE VOTE",
  description: "Explore U.S. Senate and House races and campaign finance in all 50 states, plus Kentucky’s full ballot guide with officeholders and districts.",
  headline: "Kentucky’s federal elections.",
  lede: "Find a contest. Compare candidates.",
  heroImageAlt: "",
  founderName: "Luke Wyatt",
  founderRole: "Founder"
} as const;
export const NEWS_CATEGORIES = ["Candidate statements", "Campaign finance", "PAC activity", "Polls", "Debates", "Ballot measures", "Election deadlines"] as const;
export const AWAITING_CONTENT = "Awaiting content";
export const COPY_FIELDS = ["mission", "founderBio", "ownership", "funding", "affiliations", "editorialStandards", "correctionsPolicy", "contactMethod"] as const;
type CopyField = (typeof COPY_FIELDS)[number];
export type SiteCopy = Record<CopyField, string | null> & {
  logoKey: string | null;
  heroKey: string | null;
  founderKey: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};
export const COPY_LABELS: Record<CopyField, string> = {
  mission: "Mission",
  founderBio: "Founder bio",
  ownership: "Ownership",
  funding: "Funding",
  affiliations: "Affiliations",
  editorialStandards: "Editorial standards",
  correctionsPolicy: "Corrections policy",
  contactMethod: "Contact method"
};
const MAX_COPY = 2000;

export function emptySiteCopy(): SiteCopy {
  return {
    mission: null,
    founderBio: null,
    ownership: null,
    funding: null,
    affiliations: null,
    editorialStandards: null,
    correctionsPolicy: null,
    contactMethod: null,
    logoKey: null,
    heroKey: null,
    founderKey: null,
    updatedAt: null,
    updatedBy: null
  };
}

export function publishedCopy(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text ? text : null;
}

export function readCopyField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > MAX_COPY) return null;
  return text;
}

export function copyFromItem(item: Record<string, unknown> | null): SiteCopy {
  const copy = emptySiteCopy();
  if (!item) return copy;
  for (const field of COPY_FIELDS) copy[field] = publishedCopy(typeof item[field] === "string" ? item[field] : null);
  copy.logoKey = mediaKey(item.logoKey);
  copy.heroKey = mediaKey(item.heroKey);
  copy.founderKey = mediaKey(item.founderKey);
  copy.updatedAt = typeof item.updatedAt === "string" ? item.updatedAt : null;
  copy.updatedBy = typeof item.updatedBy === "string" ? item.updatedBy : null;
  return copy;
}

function mediaKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("brand/") || value.includes(".")) return null;
  return value;
}
export type MediaSlot = "logo" | "hero" | "founder";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_MEDIA_BYTES = 2_000_000;

export function parseMediaSlot(value: unknown): MediaSlot | null {
  if (value === "logo" || value === "hero" || value === "founder") return value;
  return null;
}

export function extensionForType(contentType: string): string | null {
  return TYPES[contentType] ?? null;
}

export function isBrandKey(slot: MediaSlot, key: string): boolean {
  return key.startsWith(`brand/${slot}/`) && !key.includes(".") && key.length < 180;
}

export function clampCrop(input: { width: number; height: number; x: number; y: number; size: number; }): { x: number; y: number; size: number; } {
  const limit = Math.max(1, Math.min(input.width, input.height));
  const size = Math.min(Math.max(1, Math.floor(input.size)), limit);
  const x = Math.min(Math.max(0, Math.floor(input.x)), Math.max(0, input.width - size));
  const y = Math.min(Math.max(0, Math.floor(input.y)), Math.max(0, input.height - size));
  return { x, y, size };
}
export type IndexEntry = {
  g: "Pages" | "Races" | "Candidates" | "Committees";
  t: string;
  s: string;
  h: string;
  i?: "home" | "ballot" | "news" | "money" | "ask" | "building" | "pin" | "info";
  img?: string | null;
};

function scoreEntry(entry: IndexEntry, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const title = entry.t.toLowerCase();
  if (title.startsWith(q)) return 4;
  if (title.split(/[\s,.()"-]+/).some(word => word.startsWith(q))) return 3;
  if (title.includes(q)) return 2;
  if (entry.s.toLowerCase().includes(q)) return 1;
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length > 1 && words.every(word => `${title} ${entry.s.toLowerCase()}`.includes(word))) return 1;
  return 0;
}

export function searchIndex(entries: readonly IndexEntry[], query: string, limit = 20): IndexEntry[] {
  return entries.map(entry => [entry, scoreEntry(entry, query)] as const).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([entry]) => entry);
}

export function looksLikeQuestion(text: string): boolean {
  return /\?$/.test(text) || /^(who|what|how|where|when|why|which|is|are|does|did|can|will)\b/i.test(text) || text.trim().split(/\s+/).length >= 4;
}
type Section = { id: string; label: string; short: string; href: string; icon: IconName; };
export const SECTIONS = [{ id: "map", label: "Election Map", short: "Map", href: "/states", icon: "map" }, { id: "ask", label: "AI Tool", short: "AI Tool", href: "/ask", icon: "ask" }, { id: "news", label: "News", short: "News", href: "/news", icon: "news" }, { id: "money", label: "Finances", short: "Finances", href: "/finance", icon: "money" }, { id: "races", label: "Races to Watch", short: "Races", href: "/races", icon: "star" }, { id: "compare", label: "Compare", short: "Compare", href: "/compare", icon: "swap" }, { id: "affects", label: "Affects Me", short: "Affects Me", href: "/affects-me", icon: "pin" }, { id: "media", label: "Podcast & Videos", short: "Videos", href: "/videos", icon: "play" }, {
  id: "measures",
  label: "Ballot Measures",
  short: "Measures",
  href: "/measures",
  icon: "star"
}] as const satisfies ReadonlyArray<Section>;
export const PRIMARY = SECTIONS.filter(({ id }) => ["map", "ask", "news", "money", "compare"].includes(id));
export const MORE = SECTIONS.filter(item => !PRIMARY.includes(item));

export function menuLabel(item: Section) {
  return ["media", "measures"].includes(item.id) ? item.label + " · Coming next" : item.label;
}
export type SectionId = (typeof SECTIONS)[number]["id"];

export function section(id: SectionId): Section {
  return SECTIONS.find(item => item.id === id) as Section;
}
export const HOME_NAV = { href: "/", label: "Home", short: "Home", icon: "home" } as const;
export const MOBILE_TAB_IDS = ["map", "ask", "news", "money"] as const satisfies ReadonlyArray<SectionId>;
export const MY_RACES = { href: "/ballot", label: "My races" } as const;
export const WHERE_TO_VOTE = "Where to vote";
export const MY_RACES_CRUMB = { href: "/ballot", label: "My races", yours: true } as const;

export function sectionOf(pathname: string): SectionId | null {
  if (/^\/races\/[^/]+\/compare(\/|$)/.test(pathname) || /^\/compare(\/|$)/.test(pathname)) return "compare";
  if (/^\/(states|ballot|local)(\/|$)/.test(pathname)) return "map";
  if (/^\/ask(\/|$)/.test(pathname)) return "ask";
  if (/^\/news(\/|$)/.test(pathname)) return "news";
  if (/^\/finance(\/|$)/.test(pathname)) return "money";
  if (/^\/(races|candidates)(\/|$)/.test(pathname)) return "races";
  if (/^\/affects-me(\/|$)/.test(pathname)) return "affects";
  if (/^\/videos(\/|$)/.test(pathname)) return "media";
  if (/^\/measures(\/|$)/.test(pathname)) return "measures";
  return null;
}
export type PartyKey = "rep" | "dem" | "ind" | "lib" | "kp" | "wi" | "oth";
export type PartyInfo = { key: PartyKey; tag: string; name: string; adjective: string; };
const TABLE: Record<PartyKey, PartyInfo> = {
  rep: { key: "rep", tag: "Republican", name: "Republican", adjective: "Republican" },
  dem: { key: "dem", tag: "Democratic", name: "Democratic", adjective: "Democratic" },
  ind: { key: "ind", tag: "Independent", name: "Independent", adjective: "Independent" },
  lib: { key: "lib", tag: "Libertarian", name: "Libertarian", adjective: "Libertarian" },
  kp: { key: "kp", tag: "Kentucky Party", name: "Kentucky Party", adjective: "Kentucky Party" },
  wi: { key: "wi", tag: "Write-in", name: "Write-in", adjective: "Write-in" },
  oth: { key: "oth", tag: "Other party", name: "Other party", adjective: "Other party" }
};

export function partyInfo(party: string | null | undefined): PartyInfo {
  const text = (party ?? "").toLowerCase();
  if (/write-?in/.test(text)) return TABLE.wi;
  if (/republican|^rep$|^r$|gop/.test(text)) return TABLE.rep;
  if (/democrat|^dem$|^d$/.test(text)) return TABLE.dem;
  if (/libertarian|^lib$/.test(text)) return TABLE.lib;
  if (/kentucky party/.test(text)) return TABLE.kp;
  if (/independent|^ind$/.test(text)) return TABLE.ind;
  return TABLE.oth;
}

export function roleLine(party: string | null | undefined): string {
  const info = partyInfo(party);
  if (info.key === "wi") return "Write-in candidate";
  if (info.key === "ind" || info.key === "oth") return `${info.adjective} candidate`;
  return `${info.adjective} nominee`;
}

export function initials(name: string): string {
  const words = name.replace(/"[^"]*"/g, " ").replace(/\b[A-Z]\.\s*/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? words[words.length - 1][0] ?? "" : "";
  return `${first}${last}`.toUpperCase();
}

export function lastName(name: string): string {
  const words = name.replace(/"[^"]*"/g, " ").split(/\s+/).filter(word => word && !/^(jr|sr|ii|iii|iv)\.?$/i.test(word));
  return words[words.length - 1] ?? name;
}
export type Side = "liberal" | "conservative";
type LeanRating = { rater: string | null; label: string; };
type RightsKind = "ads-permitted-with-limits" | "text-reprint-offered" | "commercial-license" | "ask-first" | "commercial-prohibited" | "other";
export type NewsSource = {
  id: string;
  state: string;
  name: string;
  side: Side;
  lean: string;
  ratings: LeanRating[];
  beat: string;
  rights: { kind: RightsKind; label: string; terms: string; headlines: boolean; fullText: false; commercialUse: boolean; aiUse: false; };
  site: string | null;
  feed: string | null;
  termsUrl: string | null;
};
export type StateNewsDirectory = { code: string; name: string; mix: { liberal: number; conservative: number; }; sources: NewsSource[]; };
type InventorySource = { state: string; name: string; lean: string; cover: string; republish: string; rep_cat: string; links: string; };
type InventoryRow = { mix: { lib: number; con: number; other: number; }; ad_supported: string; sources: InventorySource[]; };
const rows = inventory as Record<string, InventoryRow>;
const LINKS: Record<string, { site: string; feed?: string; terms?: string; }> = {
  "Kentucky:Kentucky Lantern": { site: "https://kentuckylantern.com/", feed: "https://kentuckylantern.com/feed/" },
  "Kentucky:Forward Kentucky": { site: "https://forwardky.com/" },
  "Kentucky:Kentucky Center for Economic Policy": {
    site: "https://kypolicy.org/",
    terms: "https://kypolicy.org/website-terms-and-conditions-of-use-and-disclosure-policy/"
  },
  "Kentucky:Kentucky’s Voice": { site: "https://www.kyvoice.org/" },
  "Kentucky:Bluegrass Institute": { site: "https://www.bipps.org/" },
  "Kentucky:The Family Foundation": { site: "https://www.kentuckyfamily.org/" }
};
const RATERS = ["MBFC", "AllSides", "InfluenceWatch"] as const;

export function rightsKind(category: string): RightsKind {
  const value = category.trim().toLowerCase();
  if (value === "ads permitted with limits") return "ads-permitted-with-limits";
  if (value === "text reprint offered") return "text-reprint-offered";
  if (value === "commercial license with conditions") return "commercial-license";
  if (value === "ask first") return "ask-first";
  if (value.startsWith("commercial use prohibited")) return "commercial-prohibited";
  return "other";
}

export function leanRatings(lean: string): LeanRating[] {
  return lean.split(";").map(part => {
    const text = part.trim();
    const match = /^(.*?)\s*\(([^)]*)\)$/.exec(text);
    const rater = match ? RATERS.find(name => match[2].includes(name)) ?? null : null;
    return { rater, label: rater && match ? match[1] : text };
  });
}

function sideOf(lean: string): Side {
  return /^conservative/i.test(lean.trim()) ? "conservative" : "liberal";
}

function source(row: InventorySource): NewsSource {
  const kind = rightsKind(row.rep_cat);
  const links = LINKS[`${row.state}:${row.name}`];
  const headlines = kind === "ads-permitted-with-limits" || kind === "text-reprint-offered";
  const terms = row.republish.includes(" / ") ? row.republish.slice(row.republish.indexOf(" / ") + 3) : row.republish;
  return {
    id: slug(`${row.state} ${row.name}`),
    state: row.state,
    name: row.name,
    side: sideOf(row.lean),
    lean: row.lean,
    ratings: leanRatings(row.lean),
    beat: row.cover,
    rights: { kind, label: row.rep_cat, terms: terms.trim(), headlines, fullText: false, commercialUse: headlines, aiUse: false },
    site: links?.site ?? null,
    feed: headlines ? links?.feed ?? null : null,
    termsUrl: links?.terms ?? null
  };
}
const CODES: Record<string, string> = Object.fromEntries(Object.entries(stateFacts).filter(([, { name }]) => name in rows).map(([postal, { name }]) => [postal, name]));

export function newsDirectoryStates(): string[] {
  return Object.keys(CODES).sort();
}

export function newsDirectory(code: string): StateNewsDirectory | null {
  const name = CODES[code.toUpperCase()];
  const row = name ? rows[name] : undefined;
  if (!name || !row) return null;
  const sources = row.sources.map(source);
  return {
    code: code.toUpperCase(),
    name,
    mix: {
      liberal: sources.filter(item => item.side === "liberal").length,
      conservative: sources.filter(item => item.side === "conservative").length
    },
    sources: [...sources.filter(item => item.side === "liberal"), ...sources.filter(item => item.side === "conservative")]
  };
}

export function sourceForFeed(feedUrl: string): NewsSource | null {
  for (const code of newsDirectoryStates()) {
    const hit = newsDirectory(code)?.sources.find(item => item.feed === feedUrl);
    if (hit) return hit;
  }
  return null;
}

export function usageLine(item: NewsSource): string {
  if (item.feed) return "Headlines from its public feed, linked to the original.";
  if (item.rights.kind === "commercial-prohibited") return "Link only. Its terms bar commercial reuse, so we never show or store its articles.";
  if (item.rights.headlines) return "Link to its site. Headlines are allowed; no feed is connected yet.";
  return "Link to its site. Reuse needs the publisher’s written permission.";
}
export type FollowType = "race" | "candidate" | "jurisdiction" | "measure" | "issue";
export type Follow = { userId: string; targetType: FollowType; targetId: string; createdAt: string; };
export const FOLLOW_LIMIT = 100;
export const FOLLOW_LIMIT_MESSAGE = `You can follow up to ${FOLLOW_LIMIT} races and candidates.`;

export function isAlertFollow(type: FollowType): boolean {
  return type === "race" || type === "candidate";
}

export function followSortKey(type: FollowType, id: string): string {
  return `FOLLOW#${type}#${id}`;
}

export function userPartition(userId: string): string {
  return `USER#${userId}`;
}

export function parseFollowType(value: unknown): FollowType | null {
  if (value === "race" || value === "candidate" || value === "jurisdiction" || value === "measure" || value === "issue") {
    return value;
  }
  return null;
}

export function parseFollowId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/.test(text)) return null;
  return text;
}
export type Target = Pick<Follow, "targetType" | "targetId">;

export function followTarget(key: string, type?: FollowType): Target {
  const state = /^state-([A-Za-z]{2})$/i.exec(key);
  const bareState = type === "jurisdiction" ? /^([A-Za-z]{2})$/.exec(key) : null;
  const race = /^\d{4}-(senate|house)-[A-Za-z]{2}(-\d{2})?$/i.test(key);
  const targetType = parseFollowType(type) ?? (state ? "jurisdiction" : race ? "race" : "candidate");
  const targetId = targetType === "jurisdiction" ? (state?.[1] ?? bareState?.[1] ?? key).toUpperCase() : key;
  return { targetType, targetId };
}

export function deviceKey({ targetType, targetId }: Target) {
  return targetType === "jurisdiction" ? `state-${targetId.toUpperCase()}` : targetId;
}

export function matches(target: Target) {
  return (item: Target) => item.targetType === target.targetType && item.targetId === target.targetId;
}
const endpoint = withBasePath("/api/v1/me/follows");

export async function writeFollow({ targetType, targetId }: Target, on: boolean) {
  try {
    const response = await fetch(endpoint, {
      method: on ? "PUT" : "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType, targetId })
    });
    if (response.ok) return null;
    if (response.status === 409) return FOLLOW_LIMIT_MESSAGE;
  } catch {}
  return "Could not update your watchlist. Please try again.";
}

export async function loadFollows(device: () => Target[], signal: AbortSignal, onMerged?: (item: Target) => void) {
  const response = await fetch(endpoint, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Watchlist unavailable");
  const { follows } = (await response.json()) as { follows: Target[]; };
  let error: string | null = null;
  for (const item of device()) {
    if (signal.aborted) break;
    if (!parseFollowId(item.targetId) || follows.some(matches(item))) {
      onMerged?.(item);
      continue;
    }
    const failure = await writeFollow(item, true);
    if (!failure) {
      follows.push(item);
      onMerged?.(item);
    } else {
      error = failure;
      break;
    }
  }
  return { follows, error };
}

export function countySlug(name: string): string {
  return name.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
