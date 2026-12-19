import { type IconName } from "@/components/ui/Icon";
export type IndexEntry = { g: "Pages" | "Races" | "Candidates" | "Committees"; t: string; s: string; h: string; i?: "home" | "ballot" | "news" | "money" | "ask" | "building" | "pin" | "info"; img?: string | null; };

function scoreEntry(entry: IndexEntry, query: string): number { const q = query.trim().toLowerCase(); if (!q) return 0; const title = entry.t.toLowerCase(); if (title.startsWith(q)) return 4; if (title.split(/[\s,.()"-]+/).some((word) => word.startsWith(q))) return 3; if (title.includes(q)) return 2; if (entry.s.toLowerCase().includes(q)) return 1;
  const words = q.split(/\s+/).filter(Boolean); if (words.length > 1 && words.every((word) => `${title} ${entry.s.toLowerCase()}`.includes(word))) return 1; return 0; }
export function searchIndex(entries: readonly IndexEntry[], query: string, limit = 20): IndexEntry[] { return entries.map((entry) => [entry, scoreEntry(entry, query)] as const).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([entry]) => entry); }
export function looksLikeQuestion(text: string): boolean { return /\?$/.test(text) || /^(who|what|how|where|when|why|which|is|are|does|did|can|will)\b/i.test(text) || text.trim().split(/\s+/).length >= 4; }
type Section = { id: string; label: string; short: string; href: string; icon: IconName; };

export const SECTIONS = [ { id: "map", label: "Election Map", short: "Map", href: "/states", icon: "map" }, { id: "ask", label: "AI Tool", short: "AI Tool", href: "/ask", icon: "ask" }, { id: "news", label: "News", short: "News", href: "/news", icon: "news" },
  { id: "money", label: "Finances", short: "Finances", href: "/finance", icon: "money" }, { id: "races", label: "Races to Watch", short: "Races", href: "/races", icon: "star" }, { id: "compare", label: "Compare", short: "Compare", href: "/compare", icon: "swap" },
  { id: "affects", label: "Affects Me", short: "Affects Me", href: "/affects-me", icon: "pin" }, { id: "media", label: "Podcast & Videos", short: "Videos", href: "/videos", icon: "play" }, { id: "measures", label: "Ballot Measures", short: "Measures", href: "/measures", icon: "star" }, ] as const satisfies ReadonlyArray<Section>;
export const PRIMARY = SECTIONS.filter(({ id }) => ["map", "ask", "news", "money", "compare"].includes(id)); export const MORE = SECTIONS.filter((item) => !PRIMARY.includes(item));
export function menuLabel(item: Section) { return ["media", "measures"].includes(item.id) ? item.label + " · Coming next" : item.label; }
export type SectionId = (typeof SECTIONS)[number]["id"];
export function section(id: SectionId): Section { return SECTIONS.find((item) => item.id === id) as Section; }
export const HOME_NAV = { href: "/", label: "Home", short: "Home", icon: "home" } as const; export const MOBILE_TAB_IDS = ["map", "ask", "news", "money"] as const satisfies ReadonlyArray<SectionId>; export const MY_RACES = { href: "/ballot", label: "My races" } as const; export const WHERE_TO_VOTE = "Where to vote";
export const MY_RACES_CRUMB = { href: "/ballot", label: "My races", yours: true } as const;

export function sectionOf(pathname: string): SectionId | null { if (/^\/races\/[^/]+\/compare(\/|$)/.test(pathname) || /^\/compare(\/|$)/.test(pathname)) return "compare"; if (/^\/(states|ballot|local)(\/|$)/.test(pathname)) return "map"; if (/^\/ask(\/|$)/.test(pathname)) return "ask"; if (/^\/news(\/|$)/.test(pathname)) return "news";
  if (/^\/finance(\/|$)/.test(pathname)) return "money"; if (/^\/(races|candidates)(\/|$)/.test(pathname)) return "races"; if (/^\/affects-me(\/|$)/.test(pathname)) return "affects"; if (/^\/videos(\/|$)/.test(pathname)) return "media"; if (/^\/measures(\/|$)/.test(pathname)) return "measures"; return null; }
export type PartyKey = "rep" | "dem" | "ind" | "lib" | "kp" | "wi" | "oth"; export type PartyInfo = { key: PartyKey; tag: string; name: string; adjective: string; };

const TABLE: Record<PartyKey, PartyInfo> = { rep: { key: "rep", tag: "Republican", name: "Republican", adjective: "Republican" }, dem: { key: "dem", tag: "Democratic", name: "Democratic", adjective: "Democratic" },
  ind: { key: "ind", tag: "Independent", name: "Independent", adjective: "Independent" }, lib: { key: "lib", tag: "Libertarian", name: "Libertarian", adjective: "Libertarian" }, kp: { key: "kp", tag: "Kentucky Party", name: "Kentucky Party", adjective: "Kentucky Party" },
  wi: { key: "wi", tag: "Write-in", name: "Write-in", adjective: "Write-in" }, oth: { key: "oth", tag: "Other party", name: "Other party", adjective: "Other party" } };

export function partyInfo(party: string | null | undefined): PartyInfo { const text = (party ?? "").toLowerCase(); if (/write-?in/.test(text)) return TABLE.wi; if (/republican|^rep$|^r$|gop/.test(text)) return TABLE.rep; if (/democrat|^dem$|^d$/.test(text)) return TABLE.dem; if (/libertarian|^lib$/.test(text)) return TABLE.lib;
  if (/kentucky party/.test(text)) return TABLE.kp; if (/independent|^ind$/.test(text)) return TABLE.ind; return TABLE.oth; }
export function roleLine(party: string | null | undefined): string { const info = partyInfo(party); if (info.key === "wi") return "Write-in candidate"; if (info.key === "ind" || info.key === "oth") return `${info.adjective} candidate`; return `${info.adjective} nominee`; }
export function initials(name: string): string { const words = name.replace(/"[^"]*"/g, " ").replace(/\b[A-Z]\.\s*/g, " ").split(/\s+/).filter(Boolean); if (words.length === 0) return ""; const first = words[0][0] ?? ""; const last = words.length > 1 ? words[words.length - 1][0] ?? "" : ""; return `${first}${last}`.toUpperCase(); }
export function lastName(name: string): string { const words = name.replace(/"[^"]*"/g, " ").split(/\s+/).filter((word) => word && !/^(jr|sr|ii|iii|iv)\.?$/i.test(word)); return words[words.length - 1] ?? name; }
