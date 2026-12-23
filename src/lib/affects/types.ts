export type DetailKey = "home" | "size" | "income" | "age" | "work";
export type DetailTag = `${DetailKey}:${string}`;
export type Household = Partial<Record<DetailKey, string>>;
export type AreaKind = "county" | "city" | "school" | "stateSenate" | "stateHouse" | "congress";
export type Area = { id: string; name: string; number?: string; href?: string };
export type AffectsPlace = {
  zip: string;
  state: string;
  precision: "zip" | "address";
  areas: Record<AreaKind, Area[]>;
  missing: AreaKind[];
};
export type PlaceResult =
  | { ok: true; place: AffectsPlace; note?: "address-not-found" | "address-ambiguous" | "address-unavailable" }
  | { ok: false; reason: "invalid" | "not-found" | "unavailable" };
export type AffectsSaved = { v: 1; t: number; place: AffectsPlace | null; household: Household };
export type Level = "local" | "state" | "federal";
export type Stage = "proposed" | "review" | "passed" | "effect";
export type Row = { key: string; label: string; text: string; section?: string };
export type Action = {
  id: string;
  level: Level;
  stage: Stage;
  stageDate: string;
  title: string;
  officialTitle: string;
  bill: string;
  lawNumber?: string;
  answer?: string;
  reach?: "general" | "group" | "place" | "narrow";
  tags: DetailTag[];
  effects: { tag: DetailTag; text: string }[];
  rows: Row[];
  missing: string[];
  estimate?: { text: string; assumptions: string[] };
  next?: { text: string; date?: string; href?: string };
  votes: Record<string, { name: string; vote: string }>;
  houseVote?: { date: string; roll: number };
  sources: { label: string; href: string }[];
  noted: boolean;
};
export type Claim = { text: string; quote: string; section: string };
export type Note = {
  bill: string;
  roll: number;
  name?: string;
  reach: "general" | "group" | "place" | "narrow";
  tags: DetailTag[];
  answer: Claim;
  effects?: (Claim & { tag: DetailTag })[];
  why?: Claim;
  changes?: Claim;
  who?: Claim;
  effective?: Claim & { date: string };
  costs?: Claim;
  eligible?: Claim;
  exempt?: Claim;
  todo?: Claim;
};
export type NotesFile = { checkedOn: string; notes: Note[]; houseVoters: Record<string, string> };

export const AREA_KINDS: AreaKind[] = ["county", "city", "school", "stateSenate", "stateHouse", "congress"];
export const AREA_LABELS: Record<AreaKind, string> = {
  county: "County",
  city: "City",
  school: "School district",
  stateSenate: "State Senate",
  stateHouse: "State House",
  congress: "U.S. House",
};
export const DETAIL_KEYS: DetailKey[] = ["home", "size", "income", "age", "work"];
export const DETAIL_OPTIONS: Record<DetailKey, { value: string; label: string }[]> = {
  home: [
    { value: "", label: "Not set" },
    { value: "own", label: "Own" },
    { value: "rent", label: "Rent" },
    { value: "other", label: "Other" },
  ],
  size: [
    { value: "", label: "Not set" },
    { value: "1", label: "1" },
    { value: "2", label: "2" },
    { value: "3-4", label: "3–4" },
    { value: "5+", label: "5 or more" },
  ],
  income: [
    { value: "", label: "Not set" },
    { value: "under-25", label: "Under $25,000" },
    { value: "25-49", label: "$25,000–$49,999" },
    { value: "50-99", label: "$50,000–$99,999" },
    { value: "100-199", label: "$100,000–$199,999" },
    { value: "200+", label: "$200,000 or more" },
  ],
  age: [
    { value: "", label: "Not set" },
    { value: "under-25", label: "Under 25" },
    { value: "25-64", label: "25–64" },
    { value: "65+", label: "65 or older" },
  ],
  work: [
    { value: "", label: "Not set" },
    { value: "farming", label: "Farming or ranching" },
    { value: "government", label: "Government or public safety" },
    { value: "private", label: "Private employer" },
    { value: "self", label: "Self-employed or business owner" },
    { value: "military", label: "Military or veteran" },
    { value: "retired", label: "Retired" },
    { value: "student", label: "Student" },
    { value: "none", label: "Not working" },
  ],
};
export const DETAIL_LABELS: Record<DetailKey, string> = {
  home: "Home",
  size: "Household size",
  income: "Yearly income",
  age: "Age",
  work: "Work",
};
export const STAGE_LABELS: Record<Stage, string> = {
  proposed: "Proposed",
  review: "Under review",
  passed: "Passed",
  effect: "In effect",
};
export const AFFECTS_KEY = "tv-affects";
export const AFFECTS_TTL_MS = 90 * 864e5;
