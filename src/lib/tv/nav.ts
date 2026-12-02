import type { IconName } from "@/components/tv/Icon";
import { stateConfig, statePath } from "@/lib/states";

export type Section = {
  /** Homepage anchor, e.g. `/#map`. */
  id: string;
  /** Full tab label for the desktop bar and the phone menu. */
  label: string;
  /** Short label for the phone tab bar. */
  short: string;
  /** The full page the tab opens. */
  href: string;
  icon: IconName;
};

/**
 * The one set of section names, in homepage order. The desktop bar, the phone
 * menu, the phone tab bar and the homepage section eyebrows all read this list.
 */
export const SECTIONS = [
  { id: "map", label: "Election Map", short: "Map", href: statePath(stateConfig()), icon: "map" },
  { id: "ask", label: "AI Tool", short: "AI Tool", href: "/ask", icon: "ask" },
  { id: "news", label: "News", short: "News", href: "/news", icon: "news" },
  { id: "money", label: "Finances", short: "Money", href: "/finance", icon: "money" },
  { id: "races", label: "Races to Watch", short: "Races", href: "/races", icon: "star" },
  { id: "compare", label: "Compare", short: "Compare", href: "/compare", icon: "swap" },
  { id: "affects", label: "Affects Me", short: "Affects Me", href: "/affects-me", icon: "pin" },
  { id: "media", label: "Podcast & Videos", short: "Videos", href: "/videos", icon: "play" },
] as const satisfies ReadonlyArray<Section>;

export type SectionId = (typeof SECTIONS)[number]["id"];

export function section(id: SectionId): Section {
  return SECTIONS.find((item) => item.id === id) as Section;
}

/** Homepage section number and name, e.g. "02 · Election Map". */
export function eyebrow(id: SectionId): string {
  const index = SECTIONS.findIndex((item) => item.id === id);
  return `${String(index + 2).padStart(2, "0")} · ${SECTIONS[index].label}`;
}

export const HOME_NAV = { href: "/", label: "Home", short: "Home", icon: "home" } as const;

/** Phone tab bar: Home plus the four sections people reach for most. Everything else is in the menu. */
export const MOBILE_TAB_IDS = ["map", "ask", "news", "money"] as const satisfies ReadonlyArray<SectionId>;

export const MY_RACES = { href: "/ballot", label: "My races" } as const;

export const WHERE_TO_VOTE = "Where to vote";

/** Breadcrumb step back to My races at the saved county. */
export const MY_RACES_CRUMB = { href: "/ballot", label: "My races", yours: true } as const;

/** Which section a path belongs to. Null on Home and on pages outside the eight sections. */
export function sectionOf(pathname: string): SectionId | null {
  if (/^\/races\/[^/]+\/compare(\/|$)/.test(pathname) || /^\/compare(\/|$)/.test(pathname)) return "compare";
  if (/^\/(states|ballot|local)(\/|$)/.test(pathname)) return "map";
  if (/^\/ask(\/|$)/.test(pathname)) return "ask";
  if (/^\/news(\/|$)/.test(pathname)) return "news";
  if (/^\/finance(\/|$)/.test(pathname)) return "money";
  if (/^\/(races|candidates)(\/|$)/.test(pathname)) return "races";
  if (/^\/affects-me(\/|$)/.test(pathname)) return "affects";
  if (/^\/videos(\/|$)/.test(pathname)) return "media";
  return null;
}
