import { STATE_CODES, isStateCode, type StateCode } from "../states";

/**
 * Current members of Congress for the 50 states, built from the public
 * unitedstates/congress-legislators dataset (CC0). Delegates for D.C. and the
 * territories are left out: the site covers the 50 states.
 */

export const LEGISLATORS_CURRENT_URL = "https://unitedstates.github.io/congress-legislators/legislators-current.json";
export const LEGISLATORS_SOCIAL_URL = "https://unitedstates.github.io/congress-legislators/legislators-social-media.json";
export const LEGISLATORS_SOURCE_NAME = "unitedstates/congress-legislators";
export const LEGISLATORS_PROJECT_URL = "https://github.com/unitedstates/congress-legislators";

export type CongressOffice = "senate" | "house";

export type CongressMember = {
  name: string;
  bioguide: string;
  state: StateCode;
  office: CongressOffice;
  /** House district number. `0` is an at-large seat. Null for senators. */
  district: number | null;
  /** Senate class 1, 2 or 3. Null for representatives. */
  senateClass: number | null;
  /** Party name spelled out, e.g. "Democratic", "Republican", "Independent". */
  party: string;
  termStart: string;
  termEnd: string;
  /** Official website from the dataset. Null when the dataset has none. */
  url: string | null;
  fecIds: string[];
  /**
   * Official account handles from legislators-social-media.json. Only keys the dataset lists.
   * `twitter` is the handle on X. `youtube` is the channel's custom name and `youtubeId` its channel id.
   */
  social: { twitter?: string; facebook?: string; youtube?: string; youtubeId?: string; instagram?: string };
};

export type CongressDataset = {
  source: string;
  sourceUrl: string;
  socialSourceUrl: string;
  projectUrl: string;
  license: string;
  /** ISO time the sync script read the dataset. */
  retrievedAt: string;
  members: CongressMember[];
};

type RawTerm = {
  type?: unknown;
  start?: unknown;
  end?: unknown;
  state?: unknown;
  district?: unknown;
  class?: unknown;
  party?: unknown;
  url?: unknown;
};

type RawLegislator = {
  id?: { bioguide?: unknown; fec?: unknown };
  name?: { first?: unknown; last?: unknown; official_full?: unknown; nickname?: unknown; suffix?: unknown };
  terms?: unknown;
};

type RawSocial = { id?: { bioguide?: unknown }; social?: Record<string, unknown> };

const PARTY_NAMES: Record<string, string> = {
  Democrat: "Democratic",
  Democratic: "Democratic",
  Republican: "Republican",
  Independent: "Independent",
  Libertarian: "Libertarian",
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function memberName(name: RawLegislator["name"]): string | null {
  const full = text(name?.official_full);
  if (full) return full;
  const first = text(name?.first);
  const last = text(name?.last);
  if (!first || !last) return null;
  const suffix = text(name?.suffix);
  return `${first} ${last}${suffix ? ` ${suffix}` : ""}`;
}

function partyName(value: unknown): string {
  const raw = text(value);
  if (!raw) return "Party not listed";
  return PARTY_NAMES[raw] ?? raw;
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/^http:\/\//i, "https://");
}

function socialHandles(row: RawSocial | undefined): CongressMember["social"] {
  const social = row?.social ?? {};
  const handles: CongressMember["social"] = {};
  const twitter = text(social.twitter);
  const facebook = text(social.facebook);
  const youtube = text(social.youtube);
  const youtubeId = text(social.youtube_id);
  const instagram = text(social.instagram);
  if (twitter) handles.twitter = twitter;
  if (facebook) handles.facebook = facebook;
  if (youtube) handles.youtube = youtube;
  if (youtubeId) handles.youtubeId = youtubeId;
  if (instagram) handles.instagram = instagram;
  return handles;
}

/** One member per current term. Rows that are missing a name, id, state or term dates are skipped, not guessed. */
export function buildCongressDataset(input: {
  current: unknown;
  social?: unknown;
  retrievedAt: string;
}): CongressDataset {
  const current = Array.isArray(input.current) ? (input.current as RawLegislator[]) : [];
  const socialRows = Array.isArray(input.social) ? (input.social as RawSocial[]) : [];
  const socialById = new Map<string, RawSocial>();
  for (const row of socialRows) {
    const id = text(row?.id?.bioguide);
    if (id) socialById.set(id, row);
  }

  const members: CongressMember[] = [];
  for (const row of current) {
    const bioguide = text(row?.id?.bioguide);
    const name = memberName(row?.name);
    const terms = Array.isArray(row?.terms) ? (row.terms as RawTerm[]) : [];
    const term = terms.at(-1);
    if (!bioguide || !name || !term) continue;
    const state = text(term.state);
    if (!state || !isStateCode(state)) continue;
    const start = text(term.start);
    const end = text(term.end);
    if (!start || !end) continue;
    const office: CongressOffice | null = term.type === "sen" ? "senate" : term.type === "rep" ? "house" : null;
    if (!office) continue;
    const district = office === "house" && typeof term.district === "number" && Number.isInteger(term.district) ? term.district : null;
    if (office === "house" && district == null) continue;
    const senateClass = office === "senate" && typeof term.class === "number" ? term.class : null;
    const fecIds = Array.isArray(row.id?.fec) ? row.id.fec.filter((id): id is string => typeof id === "string") : [];
    members.push({
      name,
      bioguide,
      state,
      office,
      district,
      senateClass,
      party: partyName(term.party),
      termStart: start,
      termEnd: end,
      url: httpsUrl(term.url),
      fecIds,
      social: socialHandles(socialById.get(bioguide)),
    });
  }

  members.sort(compareMembers);
  return {
    source: LEGISLATORS_SOURCE_NAME,
    sourceUrl: LEGISLATORS_CURRENT_URL,
    socialSourceUrl: LEGISLATORS_SOCIAL_URL,
    projectUrl: LEGISLATORS_PROJECT_URL,
    license: "CC0-1.0",
    retrievedAt: input.retrievedAt,
    members,
  };
}

const STATE_ORDER = new Map<string, number>(STATE_CODES.map((code, index) => [code, index]));

export function compareMembers(a: CongressMember, b: CongressMember): number {
  return (
    (STATE_ORDER.get(a.state) ?? 99) - (STATE_ORDER.get(b.state) ?? 99) ||
    Number(a.office === "house") - Number(b.office === "house") ||
    (a.district ?? 0) - (b.district ?? 0) ||
    (a.senateClass ?? 0) - (b.senateClass ?? 0) ||
    a.name.localeCompare(b.name, "en")
  );
}

/** Problems that should stop a sync from replacing the checked-in file. */
export function datasetProblems(dataset: CongressDataset): string[] {
  const problems: string[] = [];
  const senators = dataset.members.filter((member) => member.office === "senate");
  const representatives = dataset.members.filter((member) => member.office === "house");
  if (senators.length < 90 || senators.length > 100) problems.push(`expected about 100 senators, found ${senators.length}`);
  if (representatives.length < 400 || representatives.length > 435) problems.push(`expected about 435 representatives, found ${representatives.length}`);
  for (const code of STATE_CODES) {
    const count = senators.filter((member) => member.state === code).length;
    if (count > 2) problems.push(`${code} has ${count} senators`);
  }
  return problems;
}
