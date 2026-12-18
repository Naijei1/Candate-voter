import inventory from "../../../data/state-news-sources.json";
import { stateOptions } from "@/lib/data/states";

export type Side = "liberal" | "conservative";

export type LeanRating = {
  rater: string | null;
  label: string;
};

export type RightsKind =
  | "ads-permitted-with-limits"
  | "text-reprint-offered"
  | "commercial-license"
  | "ask-first"
  | "commercial-prohibited"
  | "other";

export type NewsSource = {
  id: string;
  state: string;
  name: string;
  side: Side;
  lean: string;
  ratings: LeanRating[];
  beat: string;
  rights: {
    kind: RightsKind;
    label: string;
    terms: string;
    headlines: boolean;
    fullText: false;
    commercialUse: boolean;
    aiUse: false;
  };
  site: string | null;
  feed: string | null;
  termsUrl: string | null;
};

export type StateNewsDirectory = {
  code: string;
  name: string;
  mix: { liberal: number; conservative: number };
  sources: NewsSource[];
};

type InventorySource = { state: string; name: string; lean: string; cover: string; republish: string; rep_cat: string; links: string };
type InventoryRow = { mix: { lib: number; con: number; other: number }; ad_supported: string; sources: InventorySource[] };

const rows = inventory as Record<string, InventoryRow>;

const LINKS: Record<string, { site: string; feed?: string; terms?: string }> = {
  "Kentucky:Kentucky Lantern": { site: "https://kentuckylantern.com/", feed: "https://kentuckylantern.com/feed/" },
  "Kentucky:Forward Kentucky": { site: "https://forwardky.com/" },
  "Kentucky:Kentucky Center for Economic Policy": {
    site: "https://kypolicy.org/",
    terms: "https://kypolicy.org/website-terms-and-conditions-of-use-and-disclosure-policy/",
  },
  "Kentucky:Kentucky’s Voice": { site: "https://www.kyvoice.org/" },
  "Kentucky:Bluegrass Institute": { site: "https://www.bipps.org/" },
  "Kentucky:The Family Foundation": { site: "https://www.kentuckyfamily.org/" },
};

const RATERS = ["MBFC", "AllSides", "InfluenceWatch"] as const;

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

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
  return lean.split(";").map((part) => {
    const text = part.trim();
    const match = /^(.*?)\s*\(([^)]*)\)$/.exec(text);
    const rater = match ? RATERS.find((name) => match[2].includes(name)) ?? null : null;
    return { rater, label: rater && match ? match[1] : text };
  });
}

export function sideOf(lean: string): Side {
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
    rights: {
      kind,
      label: row.rep_cat,
      terms: terms.trim(),
      headlines,
      fullText: false,
      commercialUse: headlines,
      aiUse: false,
    },
    site: links?.site ?? null,
    feed: headlines ? (links?.feed ?? null) : null,
    termsUrl: links?.terms ?? null,
  };
}

const CODES: Record<string, string> = Object.fromEntries(
  stateOptions()
    .filter(({ name }) => name in rows)
    .map(({ postal, name }) => [postal, name]),
);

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
    mix: { liberal: sources.filter((item) => item.side === "liberal").length, conservative: sources.filter((item) => item.side === "conservative").length },
    sources: [...sources.filter((item) => item.side === "liberal"), ...sources.filter((item) => item.side === "conservative")],
  };
}

export function sourceForFeed(feedUrl: string): NewsSource | null {
  for (const code of newsDirectoryStates()) {
    const hit = newsDirectory(code)?.sources.find((item) => item.feed === feedUrl);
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
