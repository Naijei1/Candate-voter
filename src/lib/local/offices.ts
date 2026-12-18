import inventory from "../../../data/local-offices-by-state.json";
import { stateOptions } from "@/lib/data/states";

export const LOCAL_CATEGORIES = [
  { id: "county", label: "County" },
  { id: "city", label: "City" },
  { id: "judicial", label: "Judicial" },
  { id: "school", label: "School" },
  { id: "special", label: "Special Districts" },
] as const;

export type LocalCategory = (typeof LOCAL_CATEGORIES)[number]["id"];

export type LocalOffice = {
  id: string;
  category: LocalCategory;
  name: string;
  note: string | null;
  onlyCounty: string | null;
};

export type StateLocalOffices = {
  code: string;
  name: string;
  offices: LocalOffice[];
  sources: string[];
};

type InventoryRow = { offices: Record<string, string>; specials: string[]; sources: string };

const HEADINGS: Record<string, LocalCategory> = {
  COUNTY: "county",
  BOROUGH: "county",
  PARISH: "county",
  "CITY, TOWN OR TOWNSHIP": "city",
  "JUDICIAL OFFICES": "judicial",
  "SCHOOLS AND EDUCATION": "school",
};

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

function splitNote(text: string): { name: string; note: string | null } {
  const match = /^(.*\S)\s*\(([^()]+)\)\.?$/.exec(text.trim());
  if (!match) return { name: text.trim().replace(/\.$/, ""), note: null };
  return { name: match[1], note: match[2] };
}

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

export function localOfficeStates(): string[] {
  return Object.keys(CODES).sort();
}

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

export function countyOffices(code: string, county: string): LocalOffice[] {
  return (localOffices(code)?.offices ?? []).filter((office) => !office.onlyCounty || office.onlyCounty === county);
}

export function categoryLabel(id: LocalCategory): string {
  return LOCAL_CATEGORIES.find((category) => category.id === id)?.label ?? id;
}

export { countySlug } from "./slug";
