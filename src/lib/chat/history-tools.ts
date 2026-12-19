import { clean } from "@/lib/core/text";
import { congresses, congressesInYear, congressStatus, congressYears, HISTORY_RETRIEVED_AT, HISTORY_SOURCES, nameMatches, normalizeName, ordinal, presidentOn, presidents, presidentsInYear, seatsLine, vicePresidents, vicePresidentsInYear, vicePresidentsOf, yearOf, type Chamber, type CongressRow, type President, type VicePresident } from "../history/us-history";
import { type ChatSource } from "./types";
import { governors, GOVERNORS_AS_OF, GOVERNORS_NOTE, GOVERNORS_SOURCE, hasGovernorRecord, type Governor } from "../governors/us-governors";
import { isPostalState, stateName } from "../data/states";
import { readLimit, integer, text, type ToolOutput, toolError } from "./tool-result";

const DEFAULT_LIMIT = 10;

const MAX_LIMIT = 50;

const KINDS = ["president", "vice_president", "congress"] as const;

type Kind = (typeof KINDS)[number];

function partyIs(control: string, wanted: string): boolean {
  const clean = (value: string) => {
    const word = normalizeName(value).replace(/s$/, "");
    return word === "democrat" ? "democratic" : word;
  };
  return clean(control) === clean(wanted);
}

function term({ number, name, party, start, end }: President | VicePresident) {
  return { number, name, party, tookOffice: start, leftOffice: end ?? "still in office" };
}

function presidentView(row: President) {
  const vicePresidents = vicePresidentsOf(row).map(vp => ({ name: vp.name, tookOffice: vp.start, leftOffice: vp.end ?? "still in office" }));
  return { ...term(row), vicePresidents };
}

function vicePresidentView(row: VicePresident) { return { ...term(row), servedUnder: row.servedUnder }; }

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

export function runUsHistory(input: Record<string, unknown>, root: string, now: Date): ToolOutput {
  const kind = input.kind;
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return toolError(`kind must be one of ${KINDS.join(", ")}`);
  const name = text(input.name, "name");
  if (!name.ok) return toolError(name.message);
  const president = text(input.president, "president");
  if (!president.ok) return toolError(president.message);
  const party = text(input.party, "party");
  if (!party.ok) return toolError(party.message);
  const number = integer(input.number, "number", 1, 60);
  if (!number.ok) return toolError(number.message);
  const congress = integer(input.congress, "congress", 1, 120);
  if (!congress.ok) return toolError(congress.message);
  const year = integer(input.year, "year", 1789, 2100);
  if (!year.ok) return toolError(year.message);
  const officeLastYear = now.getUTCFullYear();
  const congressLastYear = yearOf(congresses().at(-1)?.end ?? "") - 1;
  if (year.value != null) {
    const lastYear = kind === "congress" ? congressLastYear : officeLastYear;
    if (year.value > lastYear) return toolError(`No records after ${lastYear}. These records cover only past and current ${kind === "congress" ? "Congresses" : "officeholders"}.`);
  }
  const limit = readLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT);
  if (!limit.ok) return toolError(limit.message);
  const chamber = input.chamber == null ? null : input.chamber === "senate" || input.chamber === "house" ? input.chamber : undefined;
  if (chamber === undefined) return toolError("chamber must be senate or house");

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

const OFFICES = ["governor"] as const;

const MAX_ROWS = 50;

function canonicalParty(value: string): string {
  const word = clean(value).replace(/s$/, "");
  if (word === "democrat" || word === "democratic") return "democratic";
  return word;
}

function view(row: Governor & { name: string; party: string }) {
  return {
    name: row.name,
    office: "governor",
    state: row.state,
    stateName: row.stateName,
    seat: `Governor of ${row.stateName}`,
    party: row.party,
    ...(row.partyNote ? { partyNote: row.partyNote } : {}),
    currentTermStart: row.termStart,
    inOfficeSince: row.inOfficeSince,
    currentTermEndsYear: row.termEndsYear,
    checkedAgainst: row.verifiedBy,
    sourceUrl: row.sources[0]?.url ?? GOVERNORS_SOURCE.url,
  };
}

function sourcesFor(rows: readonly Governor[], asOf: string): ChatSource[] {
  const sources: ChatSource[] = [];
  for (const row of rows) {
    for (const source of row.sources) sources.push({ title: source.title, url: source.url, as_of: asOf });
  }
  if (rows.length !== 1) sources.unshift({ title: `Governors — ${GOVERNORS_SOURCE.name}`, url: GOVERNORS_SOURCE.url, as_of: asOf });
  return sources;
}

export function runStateExecutives(input: Record<string, unknown>, ctxState: string | undefined): ToolOutput {
  const office = input.office == null ? "governor" : input.office;
  if (typeof office !== "string" || !(OFFICES as readonly string[]).includes(office.toLowerCase())) {
    return {
      ok: true,
      records: 0,
      sources: [],
      snippets: [],
      content: { governors: [], note: `No records for ${String(office).slice(0, 60)}. This tool covers governors only. Do not guess who holds that office or their party.` },
    };
  }
  const state = input.state == null ? null : typeof input.state === "string" && isPostalState(input.state.trim().toUpperCase()) ? input.state.trim().toUpperCase() : undefined;
  if (state === undefined) return toolError("state must be a two-letter postal code");
  const name = input.name == null ? null : typeof input.name === "string" && input.name.trim().length > 0 && input.name.length <= 80 ? clean(input.name) : undefined;
  if (name === undefined) return toolError("name must be a short, non-empty string");
  const party = input.party == null ? null : typeof input.party === "string" && input.party.trim().length > 0 && input.party.length <= 80 ? canonicalParty(input.party) : undefined;
  if (party === undefined) return toolError("party must be a short, non-empty string");

  let rows: readonly Governor[] = governors();
  const wanted = state ?? (name == null && party == null ? ctxState ?? null : null);
  if (wanted) rows = rows.filter((row) => row.state === wanted);
  if (name) rows = rows.filter((row) => row.name != null && clean(row.name).includes(name));
  if (party) rows = rows.filter((row) => row.party != null && canonicalParty(row.party) === party);
  if (!wanted && name == null && party == null) return toolError("Pass a state (two-letter postal code), a name or a party.");

  const withRecords = rows.filter(hasGovernorRecord);
  const gaps = rows.filter((row) => !hasGovernorRecord(row));
  const shown = withRecords.slice(0, MAX_ROWS);
  const asOf = GOVERNORS_AS_OF;
  const stateLabel = wanted ? stateName(wanted) : null;
  return {
    ok: true,
    records: shown.length,
    sources: shown.length > 0 ? sourcesFor(shown, asOf) : [],
    snippets: shown.map((row) => `${row.name} — Governor of ${row.stateName}, ${row.party}`),
    content: {
      governors: shown.map(view),
      matched: withRecords.length,
      gaps: gaps.map((row) => `${row.stateName}: no verified governor record`),
      asOf,
      note:
        shown.length === 0
          ? `No governor record matched${stateLabel ? ` for ${stateLabel}` : ""}. Say you do not have that record. Do not guess.`
          : `${GOVERNORS_NOTE} Party is as the National Governors Association lists it.`,
      ...(wanted ? { state: wanted, stateName: stateLabel } : {}),
    },
  };
}
