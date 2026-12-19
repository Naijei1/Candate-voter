import { text, upgradeHttpUrl as httpsUrl } from "@/lib/core/index";
import { STATE_CODES, isStateCode, type StateCode, houseDistrictCodes, stateConfig } from "../states";
import { default as committeesData } from "../../../data/congressional-committees.json";
import { default as incomingData } from "../../../data/incoming-congress-120.json";
import { certifiedWinner, generalResult } from "../site/ky";
import { default as officeholdersData } from "../../../data/us-congressional-officeholders.json";
import { regularSenateClass } from "../data/model";
export const LEGISLATORS_CURRENT_URL = "https://unitedstates.github.io/congress-legislators/legislators-current.json"; export const LEGISLATORS_SOCIAL_URL = "https://unitedstates.github.io/congress-legislators/legislators-social-media.json";
const LEGISLATORS_SOURCE_NAME = "unitedstates/congress-legislators"; export const LEGISLATORS_PROJECT_URL = "https://github.com/unitedstates/congress-legislators"; type CongressOffice = "senate" | "house";

export type CongressMember = { name: string; bioguide: string; state: StateCode; office: CongressOffice; district: number | null; senateClass: number | null; party: string; termStart: string; termEnd: string; url: string | null;
  fecIds: string[]; social: { twitter?: string; facebook?: string; youtube?: string; youtubeId?: string; instagram?: string }; };
export type CongressDataset = { source: string; sourceUrl: string; socialSourceUrl: string; projectUrl: string; license: string; retrievedAt: string; members: CongressMember[]; };
type RawTerm = { type?: unknown; start?: unknown; end?: unknown; state?: unknown; district?: unknown; class?: unknown; party?: unknown; url?: unknown; };
type RawLegislator = { id?: { bioguide?: unknown; fec?: unknown }; name?: { first?: unknown; last?: unknown; official_full?: unknown; nickname?: unknown; suffix?: unknown }; terms?: unknown; };
type RawSocial = { id?: { bioguide?: unknown }; social?: Record<string, unknown> }; const PARTY_NAMES: Record<string, string> = { Democrat: "Democratic", Democratic: "Democratic", Republican: "Republican", Independent: "Independent", Libertarian: "Libertarian" };

function memberName(name: RawLegislator["name"]): string | null { const full = text(name?.official_full); if (full) return full; const first = text(name?.first); const last = text(name?.last); if (!first || !last) return null; const suffix = text(name?.suffix);
  return `${first} ${last}${suffix ? ` ${suffix}` : ""}`; }
function partyName(value: unknown): string { const raw = text(value); if (!raw) return "Party not listed"; return PARTY_NAMES[raw] ?? raw; }

function socialHandles(row: RawSocial | undefined): CongressMember["social"] { const social = row?.social ?? {}; const handles: CongressMember["social"] = {}; const twitter = text(social.twitter); const facebook = text(social.facebook);
  const youtube = text(social.youtube); const youtubeId = text(social.youtube_id); const instagram = text(social.instagram); if (twitter) handles.twitter = twitter; if (facebook) handles.facebook = facebook; if (youtube) handles.youtube = youtube;
  if (youtubeId) handles.youtubeId = youtubeId; if (instagram) handles.instagram = instagram; return handles; }

export function buildCongressDataset(input: { current: unknown; social?: unknown; retrievedAt: string; }): CongressDataset { const current = Array.isArray(input.current) ? (input.current as RawLegislator[]) : [];
  const socialRows = Array.isArray(input.social) ? (input.social as RawSocial[]) : []; const socialById = new Map<string, RawSocial>(); for (const row of socialRows) { const id = text(row?.id?.bioguide); if (id) socialById.set(id, row); }
  const members: CongressMember[] = []; for (const row of current) { const bioguide = text(row?.id?.bioguide); const name = memberName(row?.name); const terms = Array.isArray(row?.terms) ? (row.terms as RawTerm[]) : []; const term = terms.at(-1);
    if (!bioguide || !name || !term) continue; const state = text(term.state); if (!state || !isStateCode(state)) continue; const start = text(term.start); const end = text(term.end); if (!start || !end) continue;
    const office: CongressOffice | null = term.type === "sen" ? "senate" : term.type === "rep" ? "house" : null; if (!office) continue; const district = office === "house" && typeof term.district === "number" && Number.isInteger(term.district) ? term.district : null;
    if (office === "house" && district == null) continue; const senateClass = office === "senate" && typeof term.class === "number" ? term.class : null; const fecIds = Array.isArray(row.id?.fec) ? row.id.fec.filter((id): id is string => typeof id === "string") : [];
    members.push({ name, bioguide, state, office, district, senateClass, party: partyName(term.party), termStart: start, termEnd: end, url: httpsUrl(term.url), fecIds, social: socialHandles(socialById.get(bioguide)) }); } members.sort(compareMembers);
  return { source: LEGISLATORS_SOURCE_NAME, sourceUrl: LEGISLATORS_CURRENT_URL, socialSourceUrl: LEGISLATORS_SOCIAL_URL, projectUrl: LEGISLATORS_PROJECT_URL, license: "CC0-1.0", retrievedAt: input.retrievedAt, members }; }
const STATE_ORDER = new Map<string, number>(STATE_CODES.map((code, index) => [code, index]));

function compareMembers(a: CongressMember, b: CongressMember): number {
  return ((STATE_ORDER.get(a.state) ?? 99) - (STATE_ORDER.get(b.state) ?? 99) || Number(a.office === "house") - Number(b.office === "house") || (a.district ?? 0) - (b.district ?? 0) || (a.senateClass ?? 0) - (b.senateClass ?? 0) ||
    a.name.localeCompare(b.name, "en")); }

export function datasetProblems(dataset: CongressDataset): string[] { const problems: string[] = []; const senators = dataset.members.filter((member) => member.office === "senate");
  const representatives = dataset.members.filter((member) => member.office === "house"); if (senators.length < 90 || senators.length > 100) problems.push(`expected about 100 senators, found ${senators.length}`);
  if (representatives.length < 400 || representatives.length > 435) problems.push(`expected about 435 representatives, found ${representatives.length}`);
  for (const code of STATE_CODES) { const count = senators.filter((member) => member.state === code).length; if (count > 2) problems.push(`${code} has ${count} senators`); } return problems; }
export const COMMITTEES_URL = "https://unitedstates.github.io/congress-legislators/committees-current.json"; export const COMMITTEE_MEMBERSHIP_URL = "https://unitedstates.github.io/congress-legislators/committee-membership-current.json";
type CommitteeChamber = "house" | "senate" | "joint"; type CommitteeRole = "Chair" | "Vice Chair" | "Co-chair" | "Ranking Member" | "Ex Officio";
type Committee = { id: string; chamber: CommitteeChamber; name: string; url: string | null; subcommittees: { id: string; name: string }[]; }; type Assignment = [id: string, role: CommitteeRole | null];
export type CommitteeDataset = { source: string; sourceUrl: string; membershipSourceUrl: string; projectUrl: string; license: string; congress: number; retrievedAt: string; committees: Committee[]; memberships: Record<string, Assignment[]>; };
type RawCommittee = { type?: unknown; name?: unknown; url?: unknown; thomas_id?: unknown; subcommittees?: unknown; }; type RawSubcommittee = { name?: unknown; thomas_id?: unknown }; type RawMember = { bioguide?: unknown; title?: unknown };

export function normalizeRole(title: unknown): CommitteeRole | null { const raw = text(title)?.toLowerCase(); if (!raw) return null; if (raw === "ranking member") return "Ranking Member"; if (raw === "ex officio") return "Ex Officio";
  if (raw.startsWith("vice")) return "Vice Chair"; if (raw.startsWith("co")) return "Co-chair"; if (raw.startsWith("chair")) return "Chair"; return null; }

export function buildCommitteeDataset(input: { committees: unknown; membership: unknown; members: readonly Pick<CongressMember, "bioguide">[]; congress: number; retrievedAt: string; }): CommitteeDataset {
  const rawCommittees = Array.isArray(input.committees) ? (input.committees as RawCommittee[]) : [];
  const rawMembership = input.membership && typeof input.membership === "object" && !Array.isArray(input.membership) ? (input.membership as Record<string, unknown>) : {}; const known = new Set(input.members.map((member) => member.bioguide));
  const committees: Committee[] = []; const names = new Map<string, string>(); for (const row of rawCommittees) { const id = text(row.thomas_id); const name = text(row.name);
    const chamber = row.type === "house" || row.type === "senate" || row.type === "joint" ? row.type : null; if (!id || !name || !chamber) continue; const subs = Array.isArray(row.subcommittees) ? (row.subcommittees as RawSubcommittee[]) : [];
    const subcommittees = subs.flatMap((sub) => { const subId = text(sub.thomas_id); const subName = text(sub.name); return subId && subName ? [{ id: `${id}${subId}`, name: subName }] : []; });
    committees.push({ id, chamber, name, url: httpsUrl(row.url), subcommittees }); names.set(id, name); for (const sub of subcommittees) names.set(sub.id, sub.name); }
  committees.sort((a, b) => a.chamber.localeCompare(b.chamber, "en") || a.name.localeCompare(b.name, "en")); const memberships: Record<string, Assignment[]> = {}; for (const [id, rows] of Object.entries(rawMembership)) {
    if (!names.has(id) || !Array.isArray(rows)) continue; for (const row of rows as RawMember[]) { const bioguide = text(row?.bioguide); if (!bioguide || !known.has(bioguide)) continue; (memberships[bioguide] ??= []).push([id, normalizeRole(row.title)]); } }
  for (const list of Object.values(memberships)) { list.sort((a, b) => a[0].length - b[0].length || (names.get(a[0]) ?? "").localeCompare(names.get(b[0]) ?? "", "en")); }
  const sorted = Object.fromEntries(Object.entries(memberships).sort(([a], [b]) => a.localeCompare(b, "en")));
  return { source: "unitedstates/congress-legislators", sourceUrl: COMMITTEES_URL, membershipSourceUrl: COMMITTEE_MEMBERSHIP_URL, projectUrl: "https://github.com/unitedstates/congress-legislators", license: "CC0-1.0", congress: input.congress,
    retrievedAt: input.retrievedAt, committees, memberships: sorted }; }

export function committeeProblems(dataset: CommitteeDataset): string[] { const problems: string[] = []; const ids = new Set(dataset.committees.flatMap((committee) => [committee.id, ...committee.subcommittees.map((sub) => sub.id)]));
  if (dataset.committees.length < 30) problems.push(`expected about 49 committees, found ${dataset.committees.length}`); const members = Object.keys(dataset.memberships).length;
  if (members < 400) problems.push(`expected assignments for about 530 members, found ${members}`);
  for (const [bioguide, list] of Object.entries(dataset.memberships)) { for (const [id] of list) if (!ids.has(id)) problems.push(`${bioguide} lists unknown committee ${id}`); } return problems; }
export function congressNumber(now: Date): number { const year = now.getUTCFullYear(); const beforeSwearingIn = year % 2 === 1 && now.getTime() < Date.UTC(year, 0, 3, 17); return Math.floor(((beforeSwearingIn ? year - 1 : year) - 1789) / 2) + 1; }

export function resolveCongress(input: { existing: Pick<CommitteeDataset, "congress" | "memberships"> | null; next: Pick<CommitteeDataset, "memberships">; now: Date }): number { const calendar = congressNumber(input.now); const { existing } = input;
  if (!existing) return calendar; if (calendar <= existing.congress) return existing.congress; const members = Object.keys(input.next.memberships); if (members.length === 0) return existing.congress;
  const unchanged = members.filter((id) => JSON.stringify(existing.memberships[id]) === JSON.stringify(input.next.memberships[id])).length; return unchanged / members.length >= 0.5 ? existing.congress : calendar; }

export function serializeCommitteeDataset(dataset: CommitteeDataset): string { const { memberships, committees, ...head } = dataset; const lines = Object.entries(memberships).map(([bioguide, list]) => `    ${JSON.stringify(bioguide)}: ${JSON.stringify(list)}`);
  const committeeLines = committees.map((committee) => `    ${JSON.stringify(committee)}`); const headLines = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  return `{\n${headLines.join(",\n")},\n  "committees": [\n${committeeLines.join(",\n")}\n  ],\n  "memberships": {\n${lines.join(",\n")}\n  }\n}\n`; }
const committeesDataset = committeesData as unknown as CommitteeDataset;
export const COMMITTEE_SOURCE = { name: committeesDataset.source, href: committeesDataset.projectUrl, dataUrl: committeesDataset.sourceUrl, membershipUrl: committeesDataset.membershipSourceUrl, congress: committeesDataset.congress, retrievedAt: committeesDataset.retrievedAt } as const;
const BY_ID = new Map<string, { committee: Committee; subcommitteeName: string | null }>();
for (const committee of committeesDataset.committees) { BY_ID.set(committee.id, { committee, subcommitteeName: null }); for (const sub of committee.subcommittees) BY_ID.set(sub.id, { committee, subcommitteeName: sub.name }); }
export type MemberAssignment = { id: string; committee: string; subcommittee: string | null; chamber: Committee["chamber"]; role: CommitteeRole | null; url: string | null; };

export function assignmentsFor(bioguide: string): MemberAssignment[] { const list: Assignment[] = committeesDataset.memberships[bioguide] ?? [];
  return list.flatMap(([id, role]) => { const hit = BY_ID.get(id); if (!hit) return []; return [{ id, committee: hit.committee.name, subcommittee: hit.subcommitteeName, chamber: hit.committee.chamber, role, url: hit.committee.url }]; }); }
export function assignmentLabel(item: MemberAssignment): string { const place = item.subcommittee ? `${item.committee}: ${item.subcommittee} Subcommittee` : item.committee; return item.role ? `${place} (${item.role})` : place; }
export function inTerm(member: {termStart: string; termEnd: string}, instant: number): boolean { return instant >= Date.parse(`${member.termStart}T17:00:00Z`) && instant < Date.parse(`${member.termEnd}T17:00:00Z`); }
const officeholdersDataset = officeholdersData as CongressDataset;
export const CONGRESS_SOURCE = { name: officeholdersDataset.source, href: officeholdersDataset.projectUrl, dataUrl: officeholdersDataset.sourceUrl, retrievedAt: officeholdersDataset.retrievedAt } as const;
export type Delegation = { state: StateCode; senators: CongressMember[]; representatives: CongressMember[]; vacantDistricts: string[]; };
export function allMembers(): readonly CongressMember[] { return officeholdersDataset.members; }

export function delegationFor(state: StateCode, now = new Date()): Delegation { const instant = now.getTime(); const members = officeholdersDataset.members.filter((member) => member.state === state && inTerm(member, instant));
  const senators = members.filter((member) => member.office === "senate"); const representatives = members.filter((member) => member.office === "house"); const seated = new Set(representatives.map((member) => districtCode(member)));
  const vacantDistricts = houseDistrictCodes(stateConfig(state)).filter((code) => !seated.has(code)); return { state, senators, representatives, vacantDistricts }; }
function districtCode(member: Pick<CongressMember, "district">): string { return String(member.district ?? 0).padStart(2, "0"); }
export function seatLabel(member: Pick<CongressMember, "office" | "district">): string { if (member.office === "senate") return "U.S. Senator"; return member.district ? `U.S. Representative, District ${member.district}` : "U.S. Representative, at-large"; }

export function memberForRace(raceId: string, now = new Date()): CongressMember[] { const match = /^\d{4}-(senate|house)-([A-Z]{2})(?:-(\d{2}))?$/.exec(raceId); if (!match) return []; const delegation = delegationFor(match[2] as StateCode, now);
  if (match[1] === "senate") { const senateClass = regularSenateClass(Number(raceId.slice(0, 4))); const seat = senateClass == null ? [] : delegation.senators.filter((member) => member.senateClass === senateClass);
    return seat.length === 1 ? seat : delegation.senators; } return delegation.representatives.filter((member) => districtCode(member) === match[3]); }
export function memberByBioguide(bioguide: string): CongressMember | null { return officeholdersDataset.members.find((member) => member.bioguide === bioguide) ?? null; }
type IncomingStatus = "certified" | "unofficial" | "continuing" | "pending"; type IncomingKind = "new" | "reelected" | "continuing" | "pending";

export type IncomingSeat = { state: StateCode; office: "senate" | "house"; district: number | null; senateClass: number | null; name: string | null; party: string | null; bioguide: string | null; kind: IncomingKind; status: IncomingStatus;
  certifiedOn?: string; termEndsYear: number | null; note: string | null; source: string; };
type IncomingSource = { id: string; name: string; basis: string; url: string | null }; type Dataset = { congress: number; convenes: string; asOf: string; sources: IncomingSource[]; delegatesLeftOut: string[]; seats: unknown[]; };
const incomingDataset = incomingData as unknown as Dataset;
export const INCOMING = { congress: incomingDataset.congress, convenes: incomingDataset.convenes, convenesAt: Date.parse(`${incomingDataset.convenes}T17:00:00Z`), asOf: incomingDataset.asOf, delegatesLeftOut: incomingDataset.delegatesLeftOut } as const;
export const INCOMING_SOURCES: readonly IncomingSource[] = incomingDataset.sources; export const INCOMING_HEADING = "Incoming Congress (takes office Jan 3, 2027)"; export const MEMBERS_ELECT_HEADING = "Members-elect (unofficial until certified)";
function tokens(name: string): string[] { return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); }
function partyFromBallot(party: string | undefined): string | null { if (!party) return null; if (/^democrat/i.test(party)) return "Democratic"; if (/^republican/i.test(party)) return "Republican"; return party.replace(/ Party$/i, ""); }
function kentuckyRaceId(seat: Pick<IncomingSeat, "office" | "district">): string { return seat.office === "senate" ? "2026-senate-KY" : `2026-house-KY-${String(seat.district ?? 0).padStart(2, "0")}`; }

function withKentuckyCertified(seat: IncomingSeat): IncomingSeat { if (seat.state !== "KY" || seat.status === "continuing") return seat; const result = generalResult(kentuckyRaceId(seat));
  const winner = result?.status === "certified" ? certifiedWinner(result) : null; if (!result || result.status !== "certified" || !winner) return seat; const sheet = seat.name ? tokens(seat.name) : []; const certified = tokens(winner.name);
  const sameAsSheet = sheet.length > 0 && sheet.every((token) => certified.includes(token));
  return { ...seat, name: sameAsSheet && seat.name ? seat.name : winner.name, party: partyFromBallot(winner.party) ?? seat.party, bioguide: sameAsSheet ? seat.bioguide : null, status: "certified", certifiedOn: result.certificationDate, source: "ky-sbe" }; }
let cached: IncomingSeat[] | null = null;
export function incomingSeats(): readonly IncomingSeat[] { cached ??= (incomingDataset.seats as unknown as IncomingSeat[]).map(withKentuckyCertified); return cached; }
export type IncomingDelegation = { state: StateCode; senators: IncomingSeat[]; representatives: IncomingSeat[] };

export function incomingFor(state: StateCode): IncomingDelegation { const seats = incomingSeats().filter((seat) => seat.state === state);
  return { state, senators: seats.filter((seat) => seat.office === "senate").sort((a, b) => (a.senateClass ?? 0) - (b.senateClass ?? 0)), representatives: seats.filter((seat) => seat.office === "house").sort((a, b) => (a.district ?? 0) - (b.district ?? 0)) }; }
export function incomingSource(id: string): IncomingSource | null { return INCOMING_SOURCES.find((source) => source.id === id) ?? null; }
type IncomingCounts = { total: number; certified: number; unofficial: number; continuing: number; pending: number };

export function incomingCounts(seats: readonly IncomingSeat[] = incomingSeats()): IncomingCounts { const count = (status: IncomingStatus) => seats.filter((seat) => seat.status === status).length;
  return { total: seats.length, certified: count("certified"), unofficial: count("unofficial"), continuing: count("continuing"), pending: count("pending") }; }

export function incomingSeatLabel(seat: Pick<IncomingSeat, "office" | "district" | "senateClass">): string { if (seat.office === "senate") return seat.senateClass ? `U.S. Senator, Class ${seat.senateClass}` : "U.S. Senator";
  return seat.district ? `U.S. Representative, District ${seat.district}` : "U.S. Representative, at-large"; }
export function incomingStatusLabel(seat: IncomingSeat): string { if (seat.status === "pending") return "Result pending"; if (seat.status === "certified") return "Certified"; if (seat.status === "continuing") return "Continuing senator"; return "Unofficial"; }

function seated(seat: IncomingSeat, members: readonly CongressMember[]): boolean { return members.some((member) => { if (member.state !== seat.state || member.office !== seat.office) return false;
    if (Date.parse(`${member.termEnd}T17:00:00Z`) <= INCOMING.convenesAt) return false; return seat.office === "house" ? (member.district ?? 0) === (seat.district ?? 0) : member.senateClass === seat.senateClass || member.bioguide === seat.bioguide; }); }
type IncomingPhase = { phase: "incoming" } | { phase: "sworn-in"; seated: number; decided: number } | { phase: "handed-over"; seated: number; decided: number };

export function incomingPhase(now = new Date(), members: readonly CongressMember[] = allMembers(), seats: readonly IncomingSeat[] = incomingSeats()): IncomingPhase { if (now.getTime() < INCOMING.convenesAt) return { phase: "incoming" };
  const decided = seats.filter((seat) => seat.status !== "pending"); const count = decided.filter((seat) => seated(seat, members)).length;
  return count >= Math.ceil(decided.length * 0.9) ? { phase: "handed-over", seated: count, decided: decided.length } : { phase: "sworn-in", seated: count, decided: decided.length }; }

export function incomingHandoverMessage(members: readonly CongressMember[], now = new Date()): string | null { const phase = incomingPhase(now, members); if (phase.phase === "incoming") return null; if (phase.phase === "handed-over") {
    return `Incoming Congress: ${phase.seated} of ${phase.decided} decided seats are now in the synced member list. The "Incoming Congress" sections hide themselves; data/incoming-congress-120.json and docs/incoming-congress.md can be deleted.`; }
  return `Incoming Congress: the 120th Congress has convened, but only ${phase.seated} of ${phase.decided} decided seats are in the synced member list yet. The "Incoming Congress" sections stay until the next sync.`; }
type SocialPlatform = "x" | "facebook" | "youtube" | "instagram"; type SocialLink = { platform: SocialPlatform; network: string; href: string; handle: string; };
const NETWORK: Record<SocialPlatform, string> = { x: "X", facebook: "Facebook", youtube: "YouTube", instagram: "Instagram" }; const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/; const FACEBOOK_HANDLE = /^[A-Za-z0-9.\-]{1,80}$/; const INSTAGRAM_HANDLE = /^[A-Za-z0-9._]{1,30}$/;
const YOUTUBE_NAME = /^[A-Za-z0-9._\-]{1,100}$/; const YOUTUBE_CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

export function socialLinks(social: CongressMember["social"] | undefined): SocialLink[] { const links: SocialLink[] = []; if (!social) return links; const { twitter, facebook, youtube, youtubeId, instagram } = social;
  if (twitter && X_HANDLE.test(twitter)) links.push({ platform: "x", network: NETWORK.x, href: `https://x.com/${twitter}`, handle: `@${twitter}` });
  if (facebook && FACEBOOK_HANDLE.test(facebook)) links.push({ platform: "facebook", network: NETWORK.facebook, href: `https://www.facebook.com/${facebook}`, handle: facebook });
  if (youtubeId && YOUTUBE_CHANNEL_ID.test(youtubeId)) { links.push({ platform: "youtube", network: NETWORK.youtube, href: `https://www.youtube.com/channel/${youtubeId}`, handle: youtube && YOUTUBE_NAME.test(youtube) ? youtube : youtubeId });
  } else if (youtube && YOUTUBE_NAME.test(youtube)) { links.push({ platform: "youtube", network: NETWORK.youtube, href: `https://www.youtube.com/user/${youtube}`, handle: youtube }); }
  if (instagram && INSTAGRAM_HANDLE.test(instagram)) links.push({ platform: "instagram", network: NETWORK.instagram, href: `https://www.instagram.com/${instagram}/`, handle: `@${instagram}` }); return links; }
export function socialLabel(name: string, link: SocialLink): string { return `${name} on ${link.network}, ${link.handle}`; }
