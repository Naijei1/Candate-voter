import { governors, GOVERNORS_AS_OF, GOVERNORS_NOTE, GOVERNORS_SOURCE, hasGovernorRecord, type Governor } from "../governors/us-governors";
import { isPostalState, stateName } from "../data/states";
import type { ToolOutput } from "./tools";
import type { ChatSource } from "./types";

const OFFICES = ["governor"] as const;
const MAX_ROWS = 50;

export const STATE_EXECUTIVES_TOOL = {
  name: "get_state_executives",
  description:
    "ONLY for governors, never for U.S. Senators or Representatives (use list_officeholders for them). The sitting governor of a U.S. state (name, party, current term start, year the term ends, and when the person took office), from the National Governors Association with each row checked against the governor's official state page. Pass state (a two-letter postal code), or name or party to list matching governors across the 50 states. Governors elected in November 2026 appear once NGA lists them as current. Only governors are covered: no lieutenant governors, attorneys general, secretaries of state, mayors or other state or local officials. For those, say you do not have that record. Not for U.S. Senators or Representatives (use list_officeholders).",
  inputSchema: {
    type: "object",
    properties: {
      state: { type: "string", description: "Two-letter postal code of one of the 50 states." },
      office: { type: "string", enum: [...OFFICES], description: "Only governor is covered." },
      name: { type: "string", description: "Part of a governor's name, such as Beshear." },
      party: { type: "string", description: "Party name such as Republican or Democratic." },
    },
  },
} as const;

function fail(message: string): ToolOutput {
  return { ok: false, unavailable: false, message };
}

function clean(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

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
  if (state === undefined) return fail("state must be a two-letter postal code");
  const name = input.name == null ? null : typeof input.name === "string" && input.name.trim().length > 0 && input.name.length <= 80 ? clean(input.name) : undefined;
  if (name === undefined) return fail("name must be a short, non-empty string");
  const party = input.party == null ? null : typeof input.party === "string" && input.party.trim().length > 0 && input.party.length <= 80 ? canonicalParty(input.party) : undefined;
  if (party === undefined) return fail("party must be a short, non-empty string");

  let rows: readonly Governor[] = governors();
  const wanted = state ?? (name == null && party == null ? ctxState ?? null : null);
  if (wanted) rows = rows.filter((row) => row.state === wanted);
  if (name) rows = rows.filter((row) => row.name != null && clean(row.name).includes(name));
  if (party) rows = rows.filter((row) => row.party != null && canonicalParty(row.party) === party);
  if (!wanted && name == null && party == null) return fail("Pass a state (two-letter postal code), a name or a party.");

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
