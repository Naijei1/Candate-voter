import { stateName } from "../data/states";
import { STATE_CODES } from "../states";
import type { ChatSource } from "./types";

/**
 * Grounding rule for party claims. A party named in an answer to a factual
 * affiliation question ("Which party does the governor of Kentucky belong to?")
 * must come from a tool record from the same turn that is about the person or
 * office asked about. Nothing is inferred from another office, a state's
 * delegation or the page the visitor is on. With no such record the answer is
 * "I don't have that record".
 */

export const NO_PARTY_RECORD_MARKDOWN =
  "I don't have that record. THE VOTE has party records for the current U.S. Senators and Representatives, the 50 governors, and past presidents and vice presidents. I won't guess a party.";

type Row = { obj: Record<string, unknown>; scalars: Record<string, string> };

/** Party words that count as a claim. Compounds come first so "Democratic-Republican" is one party. */
const PARTY_TERMS: ReadonlyArray<[RegExp, string]> = [
  [/\bdemocratic[\s-]republican\b/gi, "democratic-republican"],
  [/\bnational union\b/gi, "national union"],
  [/\bdemocratic[\s-]farmer[\s-]labor\b|\bDFL\b/gi, "democratic"],
  [/\bdemocrat(?:ic|s)?\b/gi, "democratic"],
  [/\brepublicans?\b|\bGOP\b/gi, "republican"],
  [/\bindependents?\b/gi, "independent"],
  [/\blibertarians?\b/gi, "libertarian"],
  [/\bgreen party\b/gi, "green"],
  [/\bconstitution party\b/gi, "constitution"],
  [/\bwhigs?\b/gi, "whig"],
  [/\bfederalists?\b/gi, "federalist"],
  [/\bprogressive party\b/gi, "progressive"],
];

export function partyTerms(text: string): Set<string> {
  const found = new Set<string>();
  let rest = text;
  for (const [pattern, term] of PARTY_TERMS) {
    if (new RegExp(pattern.source, pattern.flags).test(rest)) found.add(term);
    rest = rest.replace(new RegExp(pattern.source, pattern.flags), " ");
  }
  return found;
}

function clean(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Every object in the tool results that has a party, with the scalar fields of the objects above it. */
function partyRows(value: unknown, inherited: Record<string, string> = {}, into: Row[] = []): Row[] {
  if (!value || typeof value !== "object") return into;
  if (Array.isArray(value)) {
    for (const item of value) partyRows(item, inherited, into);
    return into;
  }
  const obj = value as Record<string, unknown>;
  const scalars: Record<string, string> = { ...inherited };
  for (const [key, child] of Object.entries(obj)) {
    if (typeof child === "string") scalars[key] = child;
  }
  if (typeof obj.party === "string" && obj.party.trim()) into.push({ obj, scalars });
  for (const child of Object.values(obj)) partyRows(child, scalars, into);
  return into;
}

const STOP = new Set(["the", "of", "from", "in", "a", "an", "and", "current", "currently", "sitting", "state", "u", "s", "us", "for", "representing", "who"]);
const OFFICE_WORDS: Record<string, "governor" | "senate" | "house" | "other"> = {
  governor: "governor",
  gov: "governor",
  senator: "senate",
  senators: "senate",
  sen: "senate",
  representative: "house",
  representatives: "house",
  rep: "house",
  congressman: "house",
  congresswoman: "house",
  congressperson: "house",
  mayor: "other",
  president: "other",
  vice: "other",
  lieutenant: "other",
  attorney: "other",
  general: "other",
  secretary: "other",
  treasurer: "other",
  auditor: "other",
  commissioner: "other",
  judge: "other",
  sheriff: "other",
  councilman: "other",
  councilwoman: "other",
  council: "other",
  speaker: "other",
};

const STATE_BY_NAME = new Map<string, string>();
for (const code of STATE_CODES) STATE_BY_NAME.set(clean(stateName(code)), code);

type Subject = { offices: Set<"governor" | "senate" | "house" | "other">; state: string | null; nameTokens: string[] };

function parseSubject(subject: string): Subject {
  let text = ` ${clean(subject)} `;
  let state: string | null = null;
  // Longest state names first so "west virginia" is not read as "virginia".
  for (const [name, code] of [...STATE_BY_NAME].sort((a, b) => b[0].length - a[0].length)) {
    if (text.includes(` ${name} `)) {
      state = code;
      text = text.replace(` ${name} `, " ");
      break;
    }
  }
  const offices = new Set<"governor" | "senate" | "house" | "other">();
  const nameTokens: string[] = [];
  for (const word of text.split(" ").filter(Boolean)) {
    if (STOP.has(word)) continue;
    const office = OFFICE_WORDS[word];
    if (office) offices.add(office);
    else nameTokens.push(word);
  }
  return { offices, state, nameTokens };
}

function rowMatches(row: Row, subject: Subject): boolean {
  if (subject.offices.has("other")) return false;
  const officeKind = clean(row.scalars.office ?? "");
  if (subject.offices.size > 0) {
    const wanted = [...subject.offices][0];
    if (officeKind !== wanted) return false;
  }
  if (subject.state) {
    const code = (row.scalars.state ?? "").toUpperCase();
    const named = clean(row.scalars.stateName ?? "");
    if (code !== subject.state && named !== clean(stateName(subject.state))) return false;
  }
  if (subject.nameTokens.length > 0) {
    const name = typeof row.obj.name === "string" ? clean(row.obj.name).split(" ").filter(Boolean) : [];
    if (name.length === 0) return false;
    const surname = subject.nameTokens[subject.nameTokens.length - 1];
    if (!name.includes(surname)) return false;
    // A given name must agree at least by its first letter ("Bernie" and "Bernard").
    for (const token of subject.nameTokens.slice(0, -1)) {
      if (!name.some((part) => part === token || part[0] === token[0])) return false;
    }
  } else if (subject.offices.size === 0 && !subject.state) {
    return false;
  }
  // An office with no state and no name ("the governor") has no one subject.
  if (subject.nameTokens.length === 0 && !subject.state) return false;
  return true;
}

function partiesOf(rows: readonly Row[]): Set<string> {
  const found = new Set<string>();
  for (const row of rows) for (const term of partyTerms(String(row.obj.party))) found.add(term);
  return found;
}

function label(row: Row): string {
  const name = typeof row.obj.name === "string" ? row.obj.name : "This person";
  const seat = typeof row.obj.seat === "string" ? row.obj.seat : typeof row.scalars.office === "string" && row.scalars.stateName ? `${row.scalars.office}, ${row.scalars.stateName}` : null;
  return `- **${name}**${seat ? ` (${seat})` : ""}: ${String(row.obj.party)}`;
}

/**
 * When the model picked the wrong tool for an office question ("the senator from
 * Kentucky" sent to the governor tool), the one record call that would hold the
 * answer. Null when records about the subject are already present, or when the
 * subject is not an office in one of the 50 states that THE VOTE has records for.
 */
export function missingRecordCall(subjectText: string, contents: readonly unknown[]): { tool: string; input: Record<string, unknown> } | null {
  const subject = parseSubject(subjectText);
  if (!subject.state || subject.nameTokens.length > 0 || subject.offices.size !== 1) return null;
  if (partyRows(contents).some((row) => rowMatches(row, subject))) return null;
  const office = [...subject.offices][0];
  if (office === "governor") return { tool: "get_state_executives", input: { state: subject.state } };
  if (office === "senate" || office === "house") return { tool: "list_officeholders", input: { state: subject.state, office } };
  return null;
}

export type GroundedAnswer = { answer_markdown: string; sources: ChatSource[]; refused: boolean };

/**
 * Apply the rule to a finished answer. `contents` are the successful tool
 * results of this turn. Returns the answer unchanged when every party it names
 * is on a record about the subject.
 */
export function groundPartyClaims<T extends GroundedAnswer>(input: {
  subject: string;
  answer: T;
  contents: readonly unknown[];
  sources: readonly ChatSource[];
}): T {
  const subject = parseSubject(input.subject);
  const matched = partyRows(input.contents).filter((row) => rowMatches(row, subject));
  if (matched.length === 0) {
    return { ...input.answer, answer_markdown: NO_PARTY_RECORD_MARKDOWN, sources: [], refused: true };
  }
  const supported = partiesOf(matched);
  const claimed = partyTerms(input.answer.answer_markdown);
  const everyClaimSupported = claimed.size > 0 && [...claimed].every((term) => supported.has(term));
  if (everyClaimSupported) return input.answer;
  // The answer named no party, or one the matching records do not give: show the records themselves.
  const lines = [...new Set(matched.slice(0, 6).map(label))];
  return {
    ...input.answer,
    answer_markdown: `From THE VOTE's records:\n\n${lines.join("\n")}`,
    sources: input.sources.slice(0, 6) as T["sources"],
    refused: false,
  };
}
