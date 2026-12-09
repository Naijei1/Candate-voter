import {
  congresses,
  congressesInYear,
  congressStatus,
  congressYears,
  HISTORY_RETRIEVED_AT,
  HISTORY_SOURCES,
  nameMatches,
  normalizeName,
  ordinal,
  presidentOn,
  presidents,
  presidentsInYear,
  seatsLine,
  vicePresidents,
  vicePresidentsInYear,
  vicePresidentsOf,
  yearOf,
  type Chamber,
  type CongressRow,
  type President,
  type VicePresident,
} from "../history/us-history";
import type { ToolOutput } from "./tools";
import type { ChatSource } from "./types";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const KINDS = ["president", "vice_president", "congress"] as const;
type Kind = (typeof KINDS)[number];

export const US_HISTORY_TOOL = {
  name: "get_us_history",
  description:
    "U.S. presidents, vice presidents and party control of Congress since 1789, from THE VOTE history records. kind president: who was president (filter by name, number or year). kind vice_president: filter by name, number, year, or president (the vice presidents who served under that president, for example president Lincoln). kind congress: filter by congress (the Congress number, such as 97), year, or party with chamber to list Congresses that party controlled. A Congress has Senate and House control, seat counts, dates and the president at its start. Senate counts come from Senate.gov. House counts are the initial election results from the House Clerk's History office. The 120th Congress (starts Jan. 3, 2027) is unofficial. Years with no vice president stay empty. Not about who holds office now (use list_officeholders).",
  inputSchema: {
    type: "object",
    properties: {
      kind: { type: "string", enum: [...KINDS] },
      name: { type: "string", description: "Part of a president's or vice president's name, such as Lincoln." },
      president: { type: "string", description: "kind vice_president only. Part of a president's name; returns the vice presidents who served under that president." },
      number: { type: "integer", description: "Ordinal of the president or vice president (16 is Abraham Lincoln)." },
      congress: { type: "integer", description: "Congress number, 1 to 120." },
      year: { type: "integer", description: "A calendar year, 1789 or later." },
      party: { type: "string", description: "kind congress only. Party name such as Republican or Democratic. Use with chamber." },
      chamber: { type: "string", enum: ["senate", "house"] },
      limit: { type: "integer", description: `Max rows. Default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}.` },
    },
    required: ["kind"],
  },
} as const;

function fail(message: string): ToolOutput {
  return { ok: false, unavailable: false, message };
}

function integer(value: unknown, key: string, min: number, max: number): { ok: true; value: number | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return { ok: false, message: `${key} must be an integer from ${min} to ${max}` };
  return { ok: true, value };
}

function text(value: unknown, key: string): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 80) return { ok: false, message: `${key} must be a short, non-empty string` };
  return { ok: true, value: value.trim() };
}

/** Exact party match, so "Republican" does not match "Democratic-Republican". */
function partyIs(control: string, wanted: string): boolean {
  const clean = (value: string) => {
    const word = normalizeName(value).replace(/s$/, "");
    return word === "democrat" ? "democratic" : word;
  };
  return clean(control) === clean(wanted);
}

function presidentView(row: President) {
  return {
    number: row.number,
    name: row.name,
    party: row.party,
    tookOffice: row.start,
    leftOffice: row.end ?? "still in office",
    vicePresidents: vicePresidentsOf(row).map((vp) => ({ name: vp.name, tookOffice: vp.start, leftOffice: vp.end ?? "still in office" })),
  };
}

function vicePresidentView(row: VicePresident) {
  return {
    number: row.number,
    name: row.name,
    party: row.party,
    tookOffice: row.start,
    leftOffice: row.end ?? "still in office",
    servedUnder: row.servedUnder,
  };
}

function chamberView(chamber: Chamber) {
  return {
    controllingParty: chamber.control ?? "none (no party had the most seats)",
    basis: chamber.basis,
    seats: seatsLine(chamber),
    note: chamber.controlNote ?? undefined,
  };
}

function congressView(row: CongressRow, now: Date) {
  const status = congressStatus(row, now);
  return {
    congress: `${ordinal(row.number)} Congress`,
    number: row.number,
    dates: `${row.start} to ${row.end}`,
    years: congressYears(row),
    status: status === "incoming" ? `incoming (starts ${row.start}${row.unofficial ? "; counts are unofficial until certified" : ""})` : status === "current" ? "sitting now" : "past",
    senate: chamberView(row.senate),
    house: chamberView(row.house),
    presidentAtStart: row.presidentAtStart ?? "none yet (before the first inauguration)",
    vicePresidentAtStart: row.vicePresidentAtStart ?? "none",
  };
}

function limitOf(input: Record<string, unknown>): { ok: true; value: number } | { ok: false; message: string } {
  const limit = integer(input.limit, "limit", 1, MAX_LIMIT);
  if (!limit.ok) return limit;
  return { ok: true, value: limit.value ?? DEFAULT_LIMIT };
}

export function runUsHistory(input: Record<string, unknown>, root: string, now: Date): ToolOutput {
  const kind = input.kind;
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return fail(`kind must be one of ${KINDS.join(", ")}`);
  const name = text(input.name, "name");
  if (!name.ok) return fail(name.message);
  const president = text(input.president, "president");
  if (!president.ok) return fail(president.message);
  const party = text(input.party, "party");
  if (!party.ok) return fail(party.message);
  const number = integer(input.number, "number", 1, 60);
  if (!number.ok) return fail(number.message);
  const congress = integer(input.congress, "congress", 1, 120);
  if (!congress.ok) return fail(congress.message);
  const year = integer(input.year, "year", 1789, 2100);
  if (!year.ok) return fail(year.message);
  // The records stop at the present for officeholders and at the end of the 120th Congress for Congresses.
  const officeLastYear = now.getUTCFullYear();
  const congressLastYear = yearOf(congresses().at(-1)?.end ?? "") - 1;
  if (year.value != null) {
    const lastYear = kind === "congress" ? congressLastYear : officeLastYear;
    if (year.value > lastYear) return fail(`No records after ${lastYear}. These records cover only past and current ${kind === "congress" ? "Congresses" : "officeholders"}.`);
  }
  const limit = limitOf(input);
  if (!limit.ok) return fail(limit.message);
  const chamber = input.chamber == null ? null : input.chamber === "senate" || input.chamber === "house" ? input.chamber : undefined;
  if (chamber === undefined) return fail("chamber must be senate or house");

  const page = (hash: string): ChatSource => ({ title: "History: presidents and Congress — THE VOTE", url: `${root}/history#${hash}`, as_of: HISTORY_RETRIEVED_AT });
  const senateSource = HISTORY_SOURCES.senate;
  const houseSource = HISTORY_SOURCES.house;
  const kindValue = kind as Kind;

  if (kindValue === "president") {
    let rows: readonly President[] = presidents();
    if (name.value) rows = rows.filter((row) => nameMatches(row.name, name.value as string));
    if (number.value != null) rows = rows.filter((row) => row.number === number.value);
    if (year.value != null) rows = presidentsInYear(year.value).filter((row) => rows.includes(row));
    if (congress.value != null) {
      const start = congresses().find((c) => c.number === congress.value)?.start;
      const at = start ? presidentOn(start) : null;
      rows = rows.filter((row) => row.number === at?.number);
    }
    const shown = rows.slice(0, limit.value);
    return {
      ok: true,
      records: shown.length,
      sources: [page("presidents")],
      snippets: shown.map((row) => `${row.name} (${row.party}), ${ordinal(row.number)} president, ${row.start} to ${row.end ?? "now"}`),
      content: { kind: "president", presidents: shown.map(presidentView), matched: rows.length, truncated: rows.length > shown.length, note: "Grover Cleveland and Donald Trump each have two numbers." },
    };
  }

  if (kindValue === "vice_president") {
    let rows: readonly VicePresident[] = vicePresidents();
    if (name.value) rows = rows.filter((row) => nameMatches(row.name, name.value as string));
    if (number.value != null) rows = rows.filter((row) => row.number === number.value);
    if (year.value != null) rows = vicePresidentsInYear(year.value).filter((row) => rows.includes(row));
    if (president.value) {
      const matched = presidents().filter((row) => nameMatches(row.name, president.value as string));
      const allowed = new Set(matched.flatMap((row) => vicePresidentsOf(row).map((vp) => vp.number)));
      rows = rows.filter((row) => allowed.has(row.number));
    }
    const shown = rows.slice(0, limit.value);
    return {
      ok: true,
      records: shown.length,
      sources: [page("vice-presidents")],
      snippets: shown.map((row) => `${row.name} (${row.party}), ${ordinal(row.number)} vice president, ${row.start} to ${row.end ?? "now"}, under ${row.servedUnder.join(" and ")}`),
      content: {
        kind: "vice_president",
        vicePresidents: shown.map(vicePresidentView),
        matched: rows.length,
        truncated: rows.length > shown.length,
        note: "A vice president who left office, or who became president, can leave the office empty for a time. Gaps are not filled in.",
      },
    };
  }

  let rows: readonly CongressRow[] = congresses();
  if (congress.value != null) rows = rows.filter((row) => row.number === congress.value);
  if (year.value != null) rows = congressesInYear(year.value).filter((row) => rows.includes(row));
  if (party.value) {
    const wanted = party.value;
    const sides: Array<"senate" | "house"> = chamber ? [chamber] : ["senate", "house"];
    rows = rows.filter((row) => sides.every((side) => row[side].control != null && partyIs(row[side].control as string, wanted)));
  }
  const shown = rows.slice(0, limit.value);
  return {
    ok: true,
    records: shown.length,
    sources: [page("congress"), { title: senateSource.label, url: senateSource.url as string, as_of: HISTORY_RETRIEVED_AT }, { title: houseSource.label, url: houseSource.url as string, as_of: HISTORY_RETRIEVED_AT }],
    snippets: shown.map((row) => `${ordinal(row.number)} Congress (${congressYears(row)}): Senate ${row.senate.control ?? "no majority"}, House ${row.house.control ?? "no majority"}`),
    content: {
      kind: "congress",
      congresses: shown.map((row) => congressView(row, now)),
      matched: rows.length,
      truncated: rows.length > shown.length,
      note: "Senate control is as the Senate lists it for the whole Congress. House control is the party with the most seats in the initial election results. Read each note: control sometimes changed during a Congress.",
    },
  };
}
