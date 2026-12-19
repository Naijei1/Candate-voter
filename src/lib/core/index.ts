import { type Metadata } from "next";
export function delay(ms: number): Promise<void> { return new Promise((resolve) => { setTimeout(resolve, ms); }); }
export function remainingMs(context: { getRemainingTimeInMillis?: () => number } | undefined, fallback: number): number { const reported = context?.getRemainingTimeInMillis?.(); if (typeof reported === "number") return reported; return fallback; }

export async function retry<T>(run: () => Promise<T>, { tries, backoff, sleep = delay }: { tries: number; backoff: (attempt: number, error: unknown) => number | null; sleep?: (ms: number) => Promise<void>; }): Promise<T> { if (!Number.isInteger(tries) || tries < 1) throw new RangeError("Invalid attempt count");
  for (let attempt = 1; ; attempt++) { try { return await run(); } catch (error) { if (attempt >= tries) throw error; const wait = backoff(attempt, error); if (wait === null) throw error; await sleep(wait); } } }
export function timeUntil(deadlineMs: number | undefined): number | null { if (deadlineMs == null) return null; return deadlineMs - Date.now(); }
export function numberFromEnv(value: string | undefined): number | undefined { if (!value?.trim()) return undefined; const parsed = Number(value); if (!Number.isFinite(parsed) || parsed <= 0) return undefined; return Math.floor(parsed); }
export function envText(value: string | undefined): string { return value?.trim() ?? ""; }
export function raceTitle(raceId: string): string { if (raceId.includes("-senate-")) return "U.S. Senate"; const district = raceId.slice(-2); return district === "00" ? "U.S. House At-Large" : `U.S. House District ${Number(district)}`; }
export function money(value: number | null): string { if (value == null) return "—"; return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value); }
const WHOLE_DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export function shortMoney(value: number): string { const abs = Math.abs(value); if (abs >= 999_500) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} million`; if (abs >= 1_000) return WHOLE_DOLLARS.format(Math.round(value / 1_000) * 1_000); return WHOLE_DOLLARS.format(value); }
export function parseMoney(value: unknown): number | null { if (typeof value === "number" && Number.isFinite(value)) return value; if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value); return null; }

export async function readErrorDetail(response: Response): Promise<{ message: string | null; code: string | null }> { try { const body = (await response.json()) as { message?: unknown; code?: unknown };
    return { message: typeof body.message === "string" && body.message.trim() ? body.message.trim() : null, code: typeof body.code === "string" && body.code.trim() ? body.code.trim() : null }; } catch { return { message: null, code: null }; } }

export async function errorSuffix(response: Response): Promise<string> { try { const text = await response.text(); const parsed = JSON.parse(text) as { message?: unknown }; if (typeof parsed.message !== "string") return ""; const message = parsed.message.replace(/\s+/g, " ").trim().slice(0, 300); return message ? `: ${message}` : "";
  } catch { return ""; } }
export class HttpError extends Error { constructor(public readonly status: number, message: string) { super(message); this.name = "HttpError"; } }
type JsonOptions = RequestInit & { fetchImpl?: typeof fetch; networkError?: (cause: unknown) => Error; responseError?: (response: Response) => Promise<Error>; };

export async function fetchJson<T = unknown>(url: string | URL, { fetchImpl = fetch, networkError, responseError, ...options }: JsonOptions = {}): Promise<T> { let response: Response; try { response = await fetchImpl(url, options); } catch (error) { throw networkError ? networkError(error) : error; } if (response.ok) return response.json();
  if (responseError) throw await responseError(response); throw new HttpError(response.status, `HTTP ${response.status}${await errorSuffix(response)}`); }
export function pageMeta({ path, ...metadata }: Metadata & { path: string }): Metadata { return { ...metadata, alternates: { ...metadata.alternates, canonical: path } }; }
export function clean(value: string): string { return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
export function plainText(html: string): string { return html.replace(/<[^>]*>/g, " ").replace(/&(?:quot|amp|apos|#39|#34|nbsp);/g, (entity) => ({ "&quot;": '"', "&amp;": "&", "&apos;": "'", "&#39;": "'", "&#34;": '"', "&nbsp;": " " })[entity] ?? entity).replace(/\s+/g, " ").trim(); }
export function escapeRegExp(text: string): string { return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
export function slug(text: string): string { return text .toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
export function lettersKey(name: string): string { return nameKey(name).replace(/[0-9]/g, ""); }
export function nameKey(name: string): string { return name.toLowerCase().replace(/[^a-z0-9]+/g, ""); }
export function httpsUrl(value: string | null | undefined): string | null { const text = value?.trim() ?? ""; if (!text) return null; try { const url = new URL(text); if (url.protocol !== "https:") return null; return url.toString(); } catch { return null; } }
export function upgradeHttpUrl(value: unknown): string | null { const raw = text(value); return raw && /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, "https://") : null; }
export function text(value: unknown): string | null { return typeof value === "string" && value.trim() ? value.trim() : null; }
const SMALL = new Set(["and", "for", "of", "the", "to", "in", "on", "a", "an"]); const KEEP = /^(PAC|PACs|LLC|USA|US|II|III|IV|KY|DC|DBA)$/i;

export function committeeTitle(name: string): string { return name.toLowerCase().split(/\s+/).map((word, index) => { if (KEEP.test(word.replace(/[.,]/g, ""))) return word.toUpperCase(); if (index > 0 && SMALL.has(word)) return word; return word.replace(/^([("']?)([a-z])/, (_, lead: string, letter: string) => lead + letter.toUpperCase());
    }).join(" ").replace(/,\s*Inc\.?$/i, ", Inc."); }
export function displayName(name: string): string { return name === name.toUpperCase() ? committeeTitle(name) : name; }
const ROMAN = /^(?:i{1,3}|iv|v|vi{0,3}|ix|x{1,3})$/i; const KEEP_UPPER = new Set(["USA", "US", "ISD", "CUSD", "FPD", "PUD", "LLC", "BOCES", "ESD", "MUD", "WCID", "NW", "NE", "SW", "SE"]);

export function governmentDisplayName(raw: string): string { if (raw !== raw.toUpperCase()) return raw; return raw.split(/(\s+)/).map((part) => { if (!part.trim() || /\d/.test(part)) return part; const bare = part.replace(/[^A-Za-z]/g, ""); if (KEEP_UPPER.has(bare) || (ROMAN.test(bare) && bare.length > 1)) return part;
      return part.toLowerCase().replace(/(^|[-'’/(])([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase()).replace(/^Mc([a-z])/, (_, letter: string) => `Mc${letter.toUpperCase()}`); }).join("").replace(/\b(Of|The|And|For|In|On|At)\b(?!$)/g, (word, _w, offset: number) => (offset === 0 ? word : word.toLowerCase())); }
export function buildMetadata(title: string, canonical: string, options: Metadata = {}): Metadata { return { ...options, title, alternates: { ...options.alternates, canonical } }; }
