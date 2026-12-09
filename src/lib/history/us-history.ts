import data from "../../../data/us-history.json";

/** Presidents, vice presidents and the party makeup of every Congress since 1789. See scripts/build-us-history.py. */

export type Seat = { party: string; count: number };

export type OfficeTerm = {
  number: number;
  name: string;
  start: string;
  /** Null while the person is still in office. */
  end: string | null;
  party: string;
  ideologyScore: number | null;
  ideologyLabel: string | null;
  notes: string | null;
};

export type President = OfficeTerm;
export type VicePresident = OfficeTerm & { servedUnder: string[] };

export type Chamber = {
  /** Party with the majority or the most seats. Null on a tie in the House. */
  control: string | null;
  /** majority: over half the seats. plurality: the most seats, not over half. tie: even split. listed: control as Senate.gov lists it, with fewer seats than the other party. */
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
  /** True while the party counts come from unofficial race calls. */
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
/** The workbook says presidents and vice presidents were confirmed on this day. */
export const OFFICEHOLDERS_CONFIRMED = "2026-12-03";

export const presidents = (): readonly President[] => history.presidents;
export const vicePresidents = (): readonly VicePresident[] => history.vicePresidents;
export const congresses = (): readonly CongressRow[] => history.congresses;

export type CongressStatus = "past" | "current" | "incoming";

/** From the dates, so the labels change on Jan. 3, 2027 without a data edit. */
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

/** Vice presidents whose term overlaps the presidency. Two for a president whose vice president changed. */
export function vicePresidentsOf(president: President): VicePresident[] {
  return vicePresidents().filter((vp) => overlaps(vp, president));
}

/** Presidents a vice president served beside, from the workbook's "served under" column. */
export function presidentsOf(vp: VicePresident): string[] {
  return vp.servedUnder;
}

/** The president in office on a day, or null before the first inauguration. */
export function presidentOn(day: string): President | null {
  return presidents().find((p) => p.start <= day && day < (p.end ?? FOREVER)) ?? null;
}

export function yearOf(day: string): number {
  return Number(day.slice(0, 4));
}

/** Presidents in office on any day of the year. */
export function presidentsInYear(year: number): President[] {
  return presidents().filter((p) => overlaps(p, { start: `${year}-01-01`, end: `${year + 1}-01-01` }));
}

export function vicePresidentsInYear(year: number): VicePresident[] {
  return vicePresidents().filter((vp) => overlaps(vp, { start: `${year}-01-01`, end: `${year + 1}-01-01` }));
}

/** Congresses that sat during any part of the year. A Congress ends the day before the next one starts. */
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

/** Party style key for a tag. Only the two current parties get a party color. */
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

/** "53 Republican, 46 Democratic, 1 other" in seat order. */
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
