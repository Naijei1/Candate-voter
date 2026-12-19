import type { IconName } from "@/components/tv/Icon";

export type Section = {
  id: string;
  label: string;
  short: string;
  href: string;
  icon: IconName;
};

export const SECTIONS = [
  { id: "map", label: "Election Map", short: "Map", href: "/states", icon: "map" },
  { id: "ask", label: "AI Tool", short: "AI Tool", href: "/ask", icon: "ask" },
  { id: "news", label: "News", short: "News", href: "/news", icon: "news" },
  { id: "money", label: "Finances", short: "Finances", href: "/finance", icon: "money" },
  { id: "races", label: "Races to Watch", short: "Races", href: "/races", icon: "star" },
  { id: "compare", label: "Compare", short: "Compare", href: "/compare", icon: "swap" },
  { id: "affects", label: "Affects Me", short: "Affects Me", href: "/affects-me", icon: "pin" },
  { id: "media", label: "Podcast & Videos", short: "Videos", href: "/videos", icon: "play" },
  { id: "measures", label: "Ballot Measures", short: "Measures", href: "/measures", icon: "star" },
] as const satisfies ReadonlyArray<Section>;

export const PRIMARY = SECTIONS.filter(({ id }) => ["map", "ask", "news", "money", "compare"].includes(id));
export const MORE = SECTIONS.filter((item) => !PRIMARY.includes(item));

export function menuLabel(item: Section) {
  return ["media", "measures"].includes(item.id) ? item.label + " · Coming next" : item.label;
}

export type SectionId = (typeof SECTIONS)[number]["id"];

export function section(id: SectionId): Section {
  return SECTIONS.find((item) => item.id === id) as Section;
}

export function eyebrow(id: SectionId): string {
  return SECTIONS.find((item) => item.id === id)?.label ?? "";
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
