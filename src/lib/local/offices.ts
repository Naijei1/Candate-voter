import inventory from "../../../data/local-offices-by-state.json";
import { stateOptions } from "@/lib/data/states";

/** Filter groups on the local races view, in chip order. */
export const LOCAL_CATEGORIES = [
  { id: "county", label: "County" },
  { id: "city", label: "City" },
  { id: "judicial", label: "Judicial" },
  { id: "school", label: "School" },
  { id: "special", label: "Special Districts" },
] as const;

export type LocalCategory = (typeof LOCAL_CATEGORIES)[number]["id"];

export type LocalOffice = {
  /** Stable within a state, e.g. "county-sheriff". */
  id: string;
  category: LocalCategory;
  /** Office name with the first letter capitalized, e.g. "Sheriff". */
  name: string;
  /** Trailing note from the inventory, e.g. "judicial circuit". */
  note: string | null;
  /** Set when only one county elects this office, e.g. "Jefferson". */
  onlyCounty: string | null;
};

export type StateLocalOffices = {
  code: string;
  name: string;
  offices: LocalOffice[];
  sources: string[];
};

type InventoryRow = { offices: Record<string, string>; specials: string[]; sources: string };

/** Inventory headings → filter group. Alaska's boroughs and Louisiana's parishes sit with counties. */
const HEADINGS: Record<string, LocalCategory> = {
  COUNTY: "county",
  BOROUGH: "county",
  PARISH: "county",
  "CITY, TOWN OR TOWNSHIP": "city",
  "JUDICIAL OFFICES": "judicial",
  "SCHOOLS AND EDUCATION": "school",
};

/** Offices the inventory names for one consolidated government. */
const ONLY_COUNTY: Record<string, Record<string, string>> = {
  KY: {
    "Louisville Metro Council member and mayor": "Jefferson",
    "Lexington-Fayette mayor and Urban County Council member": "Fayette",
  },
};

const rows = inventory as Record<string, InventoryRow>;

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Commonwealth’s attorney (judicial circuit)" → name and note. Inner parentheses stay in the name. */
function splitNote(text: string): { name: string; note: string | null } {
  const match = /^(.*\S)\s*\(([^()]+)\)\.?$/.exec(text.trim());
  if (!match) return { name: text.trim().replace(/\.$/, ""), note: null };
  return { name: match[1], note: match[2] };
}

/** "Trustee: Fire Protection districts, Road districts." → "Fire Protection districts, Road districts", note "Trustee". */
function special(text: string): { name: string; note: string | null } {
  const match = /^([^:]{1,60}):\s*(.+?)\.?$/.exec(text.trim());
  if (match) return { name: match[2], note: `Elected: ${match[1].toLowerCase()}` };
  return splitNote(text);
}

const CODES: Record<string, string> = Object.fromEntries(
  stateOptions()
    .filter(({ name }) => name in rows)
    .map(({ postal, name }) => [postal, name]),
);

/** Two-letter codes the inventory covers. */
export function localOfficeStates(): string[] {
  return Object.keys(CODES).sort();
}

/** The elected local offices one state has, by filter group. Null when the inventory has no row. */
export function localOffices(code: string): StateLocalOffices | null {
  const name = CODES[code.toUpperCase()];
  const row = name ? rows[name] : undefined;
  if (!name || !row) return null;
  const only = ONLY_COUNTY[code.toUpperCase()] ?? {};
  const offices: LocalOffice[] = [];
  const seen = new Set<string>();
  const add = (category: LocalCategory, parts: { name: string; note: string | null }, raw: string) => {
    let id = `${category}-${slug(parts.name)}`;
    while (seen.has(id)) id += "-x";
    seen.add(id);
    offices.push({ id, category, name: capital(parts.name), note: parts.note, onlyCounty: only[raw.trim()] ?? null });
  };
  for (const [heading, text] of Object.entries(row.offices)) {
    const category = HEADINGS[heading];
    if (!category || !text.trim()) continue;
    for (const part of text.split(" / ")) {
      if (part.trim()) add(category, splitNote(part), part);
    }
  }
  for (const text of row.specials) add("special", special(text), text);
  return { code: code.toUpperCase(), name, offices, sources: row.sources.split("·").map((item) => item.trim()).filter(Boolean) };
}

/** Offices that can be on one county's ballot: everything except another county's consolidated government. */
export function countyOffices(code: string, county: string): LocalOffice[] {
  return (localOffices(code)?.offices ?? []).filter((office) => !office.onlyCounty || office.onlyCounty === county);
}

export function categoryLabel(id: LocalCategory): string {
  return LOCAL_CATEGORIES.find((category) => category.id === id)?.label ?? id;
}

export { countySlug } from "./slug";
