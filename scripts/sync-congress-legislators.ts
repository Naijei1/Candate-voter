import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { STATE_CODES, isStateCode, type StateCode } from "../src/lib/model";

const CURRENT_URL = "https://unitedstates.github.io/congress-legislators/legislators-current.json";
const SOCIAL_URL = "https://unitedstates.github.io/congress-legislators/legislators-social-media.json";
const PROJECT_URL = "https://github.com/unitedstates/congress-legislators";
const SOURCE_NAME = "unitedstates/congress-legislators";
const OUT = path.join(process.cwd(), "data", "us-congressional-officeholders.json");
const PARTY: Record<string, string> = { Democrat: "Democratic", Democratic: "Democratic", Republican: "Republican", Independent: "Independent", Libertarian: "Libertarian" };

type CongressMember = {
  name: string;
  bioguide: string;
  state: StateCode;
  office: "senate" | "house";
  district: number | null;
  senateClass: number | null;
  party: string;
  termStart: string;
  termEnd: string;
  url: string | null;
  fecIds: string[];
  social: { twitter?: string; facebook?: string; youtube?: string; youtubeId?: string; instagram?: string };
};
type CongressDataset = {
  source: string;
  sourceUrl: string;
  socialSourceUrl: string;
  projectUrl: string;
  license: string;
  retrievedAt: string;
  members: CongressMember[];
};
type RawTerm = { type?: unknown; start?: unknown; end?: unknown; state?: unknown; district?: unknown; class?: unknown; party?: unknown; url?: unknown };
type RawLegislator = { id?: { bioguide?: unknown; fec?: unknown }; name?: { first?: unknown; last?: unknown; official_full?: unknown; suffix?: unknown }; terms?: unknown };
type RawSocial = { id?: { bioguide?: unknown }; social?: Record<string, unknown> };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const href = raw.startsWith("http://") ? `https://${raw.slice(7)}` : raw;
    const url = new URL(href);
    return url.protocol === "https:" ? href : null;
  } catch {
    return null;
  }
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

function buildCongressDataset(current: unknown, social: unknown, retrievedAt: string): CongressDataset {
  const rows = Array.isArray(current) ? current as RawLegislator[] : [];
  const socialRows = Array.isArray(social) ? social as RawSocial[] : [];
  const socialById = new Map<string, RawSocial>();
  for (const row of socialRows) {
    const id = text(row?.id?.bioguide);
    if (id) socialById.set(id, row);
  }
  const members: CongressMember[] = [];
  for (const row of rows) {
    const bioguide = text(row?.id?.bioguide);
    const name = memberName(row?.name);
    const terms = Array.isArray(row?.terms) ? row.terms as RawTerm[] : [];
    const term = terms.at(-1);
    if (!bioguide || !name || !term) continue;
    const state = text(term.state);
    if (!state || !isStateCode(state)) continue;
    const start = text(term.start);
    const end = text(term.end);
    if (!start || !end) continue;
    const office = term.type === "sen" ? "senate" : term.type === "rep" ? "house" : null;
    if (!office) continue;
    const district = office === "house" && typeof term.district === "number" && Number.isInteger(term.district) ? term.district : null;
    if (office === "house" && district == null) continue;
    const senateClass = office === "senate" && typeof term.class === "number" ? term.class : null;
    const fecIds = Array.isArray(row.id?.fec) ? row.id.fec.filter((id): id is string => typeof id === "string") : [];
    const partyRaw = text(term.party);
    members.push({
      name,
      bioguide,
      state,
      office,
      district,
      senateClass,
      party: partyRaw ? PARTY[partyRaw] ?? partyRaw : "Party not listed",
      termStart: start,
      termEnd: end,
      url: httpsUrl(term.url),
      fecIds,
      social: socialHandles(socialById.get(bioguide)),
    });
  }
  const order = new Map<string, number>(STATE_CODES.map((code, index) => [code, index]));
  members.sort((a, b) => (order.get(a.state) ?? 99) - (order.get(b.state) ?? 99) || Number(a.office === "house") - Number(b.office === "house") || (a.district ?? 0) - (b.district ?? 0) || (a.senateClass ?? 0) - (b.senateClass ?? 0) || a.name.localeCompare(b.name, "en"));
  return { source: SOURCE_NAME, sourceUrl: CURRENT_URL, socialSourceUrl: SOCIAL_URL, projectUrl: PROJECT_URL, license: "CC0-1.0", retrievedAt, members };
}

function datasetProblems(dataset: CongressDataset): string[] {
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

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "THE VOTE congress sync (+https://github.com/Naijei1/Candate-voter)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function main(): Promise<void> {
  const check = process.argv.includes("--check");
  const retrievedAt = new Date().toISOString();
  const [current, social] = await Promise.all([fetchJson(CURRENT_URL), fetchJson(SOCIAL_URL)]);
  const members = buildCongressDataset(current, social, retrievedAt);
  const problems = datasetProblems(members);
  if (problems.length > 0) throw new Error(`Refusing to write the member dataset: ${problems.join("; ")}`);
  let existing: CongressDataset | null = null;
  try { existing = JSON.parse(await readFile(OUT, "utf8")) as CongressDataset; } catch { existing = null; }
  const same = existing != null && JSON.stringify(existing.members) === JSON.stringify(members.members);
  const senators = members.members.filter((member) => member.office === "senate").length;
  const summary = `${members.members.length} members (${senators} senators, ${members.members.length - senators} representatives)`;
  if (same) {
    console.log(`Up to date: ${summary}`);
    return;
  }
  if (check) throw new Error(`Out of date: ${summary}. Run npm run sync:congress.`);
  await writeFile(OUT, `${JSON.stringify(members, null, 2)}\n`);
  console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${summary}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
