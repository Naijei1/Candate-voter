import data from "../../../data/us-history.json";

export type Seat = { party: string; count: number };

export type OfficeTerm = {
  number: number;
  name: string;
  start: string;
  end: string | null;
  party: string;
  ideologyScore: number | null;
  ideologyLabel: string | null;
  notes: string | null;
};

export type President = OfficeTerm;
export type VicePresident = OfficeTerm & { servedUnder: string[] };

export type Chamber = {
  control: string | null;
  basis: "majority" | "plurality" | "tie" | "listed";
  controlNote?: string | null;
  seats: Seat[];
  other: number;
  vacant?: number;
  undecided?: number;
  otherDetail?: Seat[] | null;
  total: number;
  delegates?: number;
  residentCommissioners?: number | null;
};

export type CongressRow = {
  number: number;
  start: string;
  end: string;
  unofficial?: boolean;
  senate: Chamber;
  house: Chamber;
  presidentAtStart: string | null;
  vicePresidentAtStart: string | null;
};

type HistoryFile = {
  retrievedAt: string;
  sources: Record<string, { label: string; url?: string; covers: string }>;
  presidents: President[];
  vicePresidents: VicePresident[];
  congresses: CongressRow[];
};

const history = data as unknown as HistoryFile;

export const HISTORY_SOURCES = history.sources;
export const HISTORY_RETRIEVED_AT = history.retrievedAt;

export const OFFICEHOLDERS_CONFIRMED = "2026-12-03";

export const presidents = (): readonly President[] => history.presidents;
export const vicePresidents = (): readonly VicePresident[] => history.vicePresidents;
export const congresses = (): readonly CongressRow[] => history.congresses;

export type CongressStatus = "past" | "current" | "incoming";

export function congressStatus(row: Pick<CongressRow, "start" | "end">, now: Date): CongressStatus {
  const day = now.toISOString().slice(0, 10);
  if (day < row.start) return "incoming";
  if (day < row.end) return "current";
  return "past";
}

export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
}

const FOREVER = "9999-12-31";

function overlaps(a: { start: string; end: string | null }, b: { start: string; end: string | null }): boolean {
  return a.start < (b.end ?? FOREVER) && (a.end ?? FOREVER) > b.start;
}

export function vicePresidentsOf(president: President): VicePresident[] {
  return vicePresidents().filter((vp) => overlaps(vp, president));
}

export function presidentsOf(vp: VicePresident): string[] {
  return vp.servedUnder;
}

export function presidentOn(day: string): President | null {
  return presidents().find((p) => p.start <= day && day < (p.end ?? FOREVER)) ?? null;
}

export function yearOf(day: string): number {
  return Number(day.slice(0, 4));
}

export function presidentsInYear(year: number): President[] {
  return presidents().filter((p) => overlaps(p, { start: `${year}-01-01`, end: `${year + 1}-01-01` }));
}

export function vicePresidentsInYear(year: number): VicePresident[] {
  return vicePresidents().filter((vp) => overlaps(vp, { start: `${year}-01-01`, end: `${year + 1}-01-01` }));
}

export function congressesInYear(year: number): CongressRow[] {
  const window = { start: `${year}-01-01`, end: `${year + 1}-01-01` };
  return congresses().filter((c) => overlaps({ start: c.start, end: c.end }, window));
}

export function termLabel(term: { start: string; end: string | null }): string {
  return `${yearOf(term.start)}\u2013${term.end ? yearOf(term.end) : "present"}`;
}

export function congressYears(c: Pick<CongressRow, "start" | "end">): string {
  return `${yearOf(c.start)}\u2013${yearOf(c.end)}`;
}

export function historyPartyKey(label: string): "rep" | "dem" | "oth" {
  const text = label.trim().toLowerCase();
  if (text === "republican") return "rep";
  if (text === "democratic") return "dem";
  return "oth";
}

export function chamberControlLabel(chamber: Chamber): string {
  if (!chamber.control) return "No party had the most seats";
  return chamber.control;
}

export function basisLabel(chamber: Chamber): string | null {
  if (chamber.basis === "plurality") return "Most seats, not a majority";
  if (chamber.basis === "tie") return "Seats split evenly";
  if (chamber.basis === "listed") return "Seat counts alone do not show control";
  return null;
}

export function seatsLine(chamber: Chamber): string {
  const parts = [...chamber.seats]
    .sort((a, b) => b.count - a.count)
    .filter((seat) => seat.count > 0)
    .map((seat) => `${seat.count} ${seat.party}`);
  if (chamber.other > 0) parts.push(`${chamber.other} other`);
  if (chamber.undecided) parts.push(`${chamber.undecided} not decided yet`);
  if (chamber.vacant) parts.push(`${chamber.vacant} vacant`);
  return parts.join(", ");
}

export function normalizeName(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

export function nameMatches(name: string, query: string): boolean {
  const needle = normalizeName(query);
  if (!needle) return false;
  const hay = normalizeName(name);
  return hay.includes(needle) || needle.split(" ").every((part) => hay.split(" ").includes(part));
}
