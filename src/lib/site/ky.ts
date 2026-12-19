import { default as certifiedResultsData } from "../../../data/ky-certified-results.json";
import { default as calendar } from "../../../data/ky-election-calendar.json";
import { stateConfig, type FullStateConfig } from "../states";
import { default as named } from "../../../data/html-character-references.json";
import { default as ballot } from "../../data/ky-ballot.json";
import { contestFields } from "@/lib/data/model";
import { money as formatMoney, clean } from "@/lib/core/index";
import { type Candidate, type Race } from "@/lib/types";
import { default as snapshot } from "../../../data/ky-news-snapshot.json";
import { default as winners } from "../../../data/ky-2026-general-winners.json";
import { default as headlines } from "../../../data/ky-result-headlines.json";
import { inTerm } from "../congress/index";
import { default as kyOfficeholdersData } from "../../../data/ky-congressional-officeholders.json";
import { default as records } from "../../data/ky-statewide.json";
import { default as stancesData } from "../../../data/ky-stances.json";
import { default as photos } from "../../../data/ky-photos.json";
import { default as overrides } from "../../../data/ky-profile-overrides.json";
import { default as profilesData } from "../../../data/ky-profiles.json";
const KY = stateConfig("KY"); export const KY_FEDERAL_RACES = [ "2026-senate-KY", "2026-house-KY-01", "2026-house-KY-02", "2026-house-KY-03", "2026-house-KY-04", "2026-house-KY-05", "2026-house-KY-06", ] as const; export const KY_ELECTION_CALENDAR = calendar; export const KY_RESULTS_SOURCE = KY.results.sourceName;
export type CertifiedCandidate = { name: string; party?: string; candidateId?: string; votes: number; winner: boolean; }; type ResultSource = { raceId: string; sourceUrl: string; retrievedAt: string };
export type CertifiedResult = ResultSource & { status: "certified"; candidates: CertifiedCandidate[]; sourcePages: number[]; countyCount: number; } & ({ election: "primary"; party: string; certificationDate: string | null } | { election: "general"; certificationDate: string }); export type PendingResult = ResultSource & { election: "general"; status: "pending"; scheduledCertificationDate: string; };
const results = certifiedResultsData as (CertifiedResult | PendingResult)[]; type Primary = CertifiedResult & { election: "primary" };
export function generalResult(raceId: string) { return results.find((result): result is PendingResult | (CertifiedResult & { election: "general" }) => result.raceId === raceId && result.election === "general"); }
export function primaryResults(raceId: string): Primary[] { return results.filter((result): result is Primary => result.raceId === raceId && result.election === "primary" && result.status === "certified"); }
export function certifiedWinner(result: CertifiedResult) { return result.candidates.find((person) => person.winner); }
type ElectionStatus = { elected?: boolean; primary?: "won" | "lost"; primaryVotes?: number; };
function normalizedName(name: string) { return name.normalize("NFKD").toLowerCase().replace(/['’"“”.]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
export function resultCandidateMatches(candidate: Pick<CertifiedCandidate, "name" | "candidateId">, person: { id?: string; name: string }) { if (candidate.candidateId && person.id) return candidate.candidateId === person.id; return normalizedName(candidate.name) === normalizedName(person.name); }

export function candidateElectionStatus(raceId: string, person: { id?: string; name: string; party: string }): ElectionStatus { const general = generalResult(raceId); const winner = general?.status === "certified" ? certifiedWinner(general) : null; const primary = primaryResults(raceId).find((result) => result.party === person.party) ?.candidates.find((candidate) => resultCandidateMatches(candidate, person));
  return { elected: Boolean(winner && resultCandidateMatches(winner, person)), primary: primary ? (primary.winner ? "won" : "lost") : undefined, primaryVotes: primary?.votes }; }
const entities: Readonly<Record<string, string>> = named.entities; const legacy = Array.from("€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ");

export function decodeHtmlEntities(text: string): string { return text.replace(/&(?:#(?:[xX][\da-fA-F]+|\d+);?|[A-Za-z][A-Za-z\d]{0,30};?)/g, (match) => {
    if (match.startsWith("&#")) { const hex = /^&#x/i.test(match); const code = Number.parseInt(match.slice(hex ? 3 : 2), hex ? 16 : 10); if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "\uFFFD"; return legacy[code - 0x80] ?? String.fromCodePoint(code); } const name = match.slice(1);
    for (let length = name.length; length > 0; length -= 1) { const prefix = name.slice(0, length); if (Object.hasOwn(entities, prefix)) return entities[prefix] + name.slice(length); } return match; }); }
export const KY_BALLOT_CHECKED = "2026-11-03";

export const KY_BALLOT_SOURCES = [ { name: KY.filings.name, url: KY.filings.href, note: "General election filings · Nov 3, 2026." }, { name: "Clerk of the House", url: "https://clerk.house.gov/member_info/electionInfo/2026/120-nominations.pdf", note: "Published Oct 8, 2026." }, { name: "FEC",
    url: `https://www.fec.gov/data/candidates/?election_year=${KY.cycle}&state=${KY.code}`, note: "Campaign totals through Oct 14, 2026." }, ] as const;
export type KyFinance = { receipts: number; disbursements: number; cash: number | null; debts: number | null; coverageStart: string | null; coverageEnd: string; report: string; sourceLabel: "FEC candidate totals" | "FEC committee report"; sourceUrl: string; committeeId: string | null; };
export type KyPerson = { id: string; name: string; party: string; role: "nominee" | "write-in"; fecCandidateId: string | null; alsoFecIds: string[]; holdsOffice: boolean; finance: KyFinance | null; }; type KyRace = { raceId: string; note: string | null; people: KyPerson[]; }; const RACES = ballot as KyRace[];
type BallotCard = { raceId: string; title: string; office: "senate" | "house"; district: string | null; people: Array<{ id: string; name: string; party: string; line: string; raised: string | null }>; };

function ballotCards(): BallotCard[] { return RACES.map((race) => { const senate = race.raceId.includes("-senate-"); const district = senate ? null : race.raceId.slice(-2);
    return { raceId: race.raceId, title: senate ? "U.S. Senate" : `U.S. House District ${Number(district)}`, office: senate ? "senate" : "house", district, people: [...race.people].sort((a, b) => a.name.localeCompare(b.name)).map((person) => ({ id: person.id, name: person.name,
          party: person.party, line: person.role === "write-in" ? "Write-in" : person.holdsOffice ? "Holds this office now" : "On the November ballot", raised: person.finance ? formatMoney(person.finance.receipts) : null })) }; }); }
export function kyBallot(raceId: string): KyRace | null { return RACES.find((race) => race.raceId === raceId) ?? null; }
export function kyPerson(id: string): { race: KyRace; person: KyPerson } | null { for (const race of RACES) { const person = race.people.find((row) => row.id === id || row.fecCandidateId === id || row.alsoFecIds.includes(id)); if (person) return { race, person }; } return null; }
export function kyBallotIds(race: KyRace): Set<string> { return new Set(race.people.flatMap((person) => [person.fecCandidateId, person.id, ...person.alsoFecIds].filter((id): id is string => Boolean(id)))); }
const BALLOT_LOADED_AT = "2026-11-03 23:59:59"; const BALLOT_UPDATED_AT = "2026-11-03T23:59:59.000Z";
export function kyBallotSeed(): { races: Race[]; candidates: Candidate[] } { const races = RACES.map((ballot) => raceRecord(ballot.raceId)); const candidates = RACES.flatMap((ballot) => ballot.people.map((person) => candidateRecord(ballot.raceId, person))); return { races, candidates }; }
function raceRecord(raceId: string): Race { const senate = raceId.includes("-senate-"); const district = senate ? null : raceId.slice(-2); return { raceId, cycle: KY.cycle, ...contestFields(KY.code, district), sourceUrl: KY_BALLOT_SOURCES[0].url, updatedAt: BALLOT_UPDATED_AT, electionStage: "general" }; }

function candidateRecord(raceId: string, person: KyPerson): Candidate { return { candidateId: person.id, raceId, displayName: person.name, nameAsFiled: person.name, office: raceId.includes("-senate-") ? "senate" : "house", partyAffiliation: affiliation(person.party), partyLabel: person.party, fecCandidateId: person.fecCandidateId,
    sourceUrl: person.fecCandidateId ? `https://www.fec.gov/data/candidate/${person.fecCandidateId}/` : KY_BALLOT_SOURCES[0].url, sourceLoadedAt: BALLOT_LOADED_AT, updatedAt: BALLOT_UPDATED_AT }; }
function affiliation(party: string): string { if (party === "Republican Party") return "REP"; if (party === "Democratic Party") return "DEM"; if (party === "Independent") return "IND"; if (party === "Libertarian Party") return "LIB"; if (party === "Write-in") return "WRI"; return "OTH"; }
const raceIds = ballotCards().map((race) => race.raceId); const kentuckyCandidates = raceIds.flatMap((raceId) => (kyBallot(raceId)?.people ?? []).map((person) => ({ ...person, raceId }))); type CandidateMention = (typeof kentuckyCandidates)[number];
function normalized(text: string): string { return clean(text.normalize("NFKD").toLowerCase()); }
function nameParts(name: string): string[] { return normalized(name).replace(/ (?:jr|sr|ii|iii|iv)$/, "").split(" "); }

export function mentionedCandidates(text: string, allowSurname = false): CandidateMention[] { const haystack = ` ${normalized(text)} `; const has = (value: string) => haystack.includes(` ${value} `);
  const full = kentuckyCandidates.filter((person) => { const parts = nameParts(person.name); const last = parts.at(-1); return has(parts.join(" ")) || (last && parts.slice(0, -1).some((part) => part.length > 1 && has(`${part} ${last}`))); }); if (!allowSurname) return full;
  return kentuckyCandidates.filter((person) => { if (full.includes(person)) return true; const surname = nameParts(person.name).at(-1); return surname && surname.length >= 3 && has(surname) && kentuckyCandidates.filter((other) => nameParts(other.name).at(-1) === surname).length === 1; }); }

export function mentionedRaces(text: string, districtShorthand = false): string[] { const ids = new Set(raceIds.filter((id) => text.toLowerCase().includes(id.toLowerCase()))); const kentuckySenate = /\b(?:(?:kentucky(?:['’]s)?|ky)\s+(?:u\.?s\.?\s+senate|senate\s+(?:race|seat|election|primary|candidates?))|senate\s+(?:race|seat|election|primary|candidates?)\s+(?:in|for)\s+kentucky)\b/i;
  if (kentuckySenate.test(text) || (districtShorthand && /\bsenate\b/i.test(text))) { ids.add("2026-senate-KY"); } const pattern = districtShorthand ? /\b(?:district\s+0?([1-6])|([1-6])(?:st|nd|rd|th)\s+(?:congressional\s+)?district)\b/gi : /\b(?:congressional\s+district\s+0?([1-6])|([1-6])(?:st|nd|rd|th)\s+congressional\s+district)\b/gi; if (!districtShorthand && !/\b(?:kentucky|ky)\b/i.test(text)) return [...ids];
  for (const match of text.matchAll(pattern)) ids.add(`2026-house-KY-0${match[1] ?? match[2]}`); return [...ids]; }
export type NewsItem = { title: string; url: string; date: string; source: string; sourceUrl: string; retrievedAt: string; personIds: string[]; raceIds: string[]; image: { url: string; credit: string } | null; }; const LANTERN = { url: "https://kentuckylantern.com/feed/", name: "Kentucky Lantern" };
const GUTHRIE = { url: "https://guthrie.house.gov/news/rss.aspx", name: "Office of Rep. Brett Guthrie", personId: "H8KY02031" }; type FeedSource = { url: string; name: string; personId?: string }; const publicationDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }); const cache = new Map<string, { at: number; items: NewsItem[] }>();
export async function latestNews(limit = 8, personId?: string): Promise<NewsItem[]> { const items = visibleNews(await loadFeed(LANTERN)); return items.filter((item) => !personId || item.personIds.includes(personId)).slice(0, limit); }
export async function latestPress(limit = 4, personId?: string): Promise<NewsItem[]> { if (personId && personId !== GUTHRIE.personId) return []; return visibleNews(await loadFeed(GUTHRIE)).slice(0, limit); }

async function loadFeed(source: FeedSource): Promise<NewsItem[]> { const hit = cache.get(source.url); if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.items; const fallback = hit?.items ?? snapshot.filter((item) => item.sourceUrl === source.url); try {
    const response = await fetch(source.url, { headers: { accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(4000), next: { revalidate: 3600 } }); if (!response.ok) return fallback; const xml = await response.text(); if (!/<rss\b/i.test(xml)) return fallback; const items = parseNewsFeed(xml, source, new Date().toISOString().slice(0, 10));
    cache.set(source.url, { at: Date.now(), items }); return items; } catch { return fallback; } }

export function parseNewsFeed(xml: string, source: FeedSource, retrievedAt: string): NewsItem[] { const items: NewsItem[] = []; for (const [block] of xml.matchAll(/<item\b[^>]*>[\s\S]*?<\/item>/gi)) { const title = text(field(block, "title")); const url = sourceLink(field(block, "link"), source); const date = new Date(decodeHtmlEntities(field(block, "pubDate")));
    if (!title || !url || Number.isNaN(date.getTime())) continue; const description = text(field(block, "description")); const tags = [...block.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map(([, value]) => text(unwrap(value))).join(" "); const story = `${title} ${description} ${tags}`; const people = source.personId ? [] : mentionedCandidates(story);
    const raceIds = source.personId ? [] : mentionedRaces(story); if (!source.personId && !people.length && !raceIds.length) continue; items.push({ title, url, date: publicationDay.format(date), source: source.name, sourceUrl: source.url, retrievedAt, personIds: source.personId ? [source.personId] : people.map((person) => person.id), raceIds: [...new Set([...raceIds, ...people.map((person) => person.raceId)])],
      image: source.personId ? null : leadImage(block, source) }); } return items.sort((a, b) => b.date.localeCompare(a.date)); }
function field(block: string, tag: string): string { return unwrap(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(block)?.[1] ?? ""); }
function unwrap(raw: string): string { const value = raw.trim(); const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(value); return cdata ? cdata[1].trim() : value.replace(/&(?:amp|lt|gt|quot|apos);/g, decodeHtmlEntities); }
function text(raw: string): string { return decodeHtmlEntities(raw).replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\s+/g, " ").trim(); }
function sourceLink(value: string, source: FeedSource): string | null { try { const url = new URL(value); if (url.hostname !== new URL(source.url).hostname || !/^https?:$/.test(url.protocol)) return null; url.protocol = "https:"; return url.href; } catch { return null; } }
function attribute(tag: string, name: string): string { const match = new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(tag); return decodeHtmlEntities(match?.[2] ?? ""); }

function leadImage(block: string, source: FeedSource): NewsItem["image"] { const media = block.match(/<media:(?:content|thumbnail)\b[^>]*>/i)?.[0]; const enclosure = [...block.matchAll(/<enclosure\b[^>]*>/gi)].find(([tag]) => attribute(tag, "type").startsWith("image/"))?.[0]; const lead = /^<figure\b[^>]*>([\s\S]*?)<\/figure>/i.exec(field(block, "content:encoded"))?.[1] ?? "";
  const image = /<img\b[^>]*>/i.exec(lead)?.[0]; const mediaUrl = media ? attribute(media, "url") : enclosure ? attribute(enclosure, "url") : ""; const inlineUrl = image && /\bwp-post-image\b/.test(attribute(image, "class")) ? attribute(image, "src") : ""; const og = [...block.matchAll(/<meta\b[^>]*>/gi)].find(([tag]) => attribute(tag, "property") === "og:image")?.[0];
  const url = sourceLink(mediaUrl || inlineUrl || (og ? attribute(og, "content") : ""), source); const caption = text(field(lead, "figcaption")); const credit = text(field(block, "media:credit")) || /\(([^()]*)\)\s*$/.exec(caption)?.[1] || caption; const outletPhoto = /\b(?:Kentucky Lantern|States Newsroom)\b/i.test(credit) && !/\b(?:Getty|Associated Press|AP Photo)\b/i.test(credit);
  return url && outletPhoto ? { url, credit } : null; }
export const KY_CONGRESSIONAL_ROSTER_SOURCE = kyOfficeholdersData[0].sourceUrl;
export function currentKentuckyOfficeholders(now = new Date()) { const instant = now.getTime(); return kyOfficeholdersData.filter(member => inTerm(member, instant)); }

function localClock(now: Date, timeZone: string): { day: string; clock: string } { const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now); const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return { day: `${value("year")}-${value("month")}-${value("day")}`, clock: `${value("hour").padStart(2, "0")}:${value("minute").padStart(2, "0")}` }; }
function closedAt(now: Date, state: FullStateConfig, timeZone: string): boolean { const { day, clock } = localClock(now, timeZone); if (day > state.generalElection) return true; if (day < state.generalElection) return false; return clock >= state.pollsClose; }
function firstPollsClosed(now: Date, state: FullStateConfig): boolean { return closedAt(now, state, state.timeZones[0]); }
function allPollsClosed(now: Date, state: FullStateConfig): boolean { return closedAt(now, state, state.timeZones[state.timeZones.length - 1]); }
export function kentuckyEasternPollsClosed(now: Date): boolean { return firstPollsClosed(now, KY); }
export function kentuckyPollsClosed(now: Date): boolean { return allPollsClosed(now, KY); }
type ResultsPhase = "before" | "partial" | "closed";
export function kentuckyResultsPhase(now: Date): ResultsPhase { if (kentuckyPollsClosed(now)) return "closed"; if (kentuckyEasternPollsClosed(now)) return "partial"; return "before"; }
export const KY_RESULTS_LINKS = [KY.results.live, KY.results.official] as const; export type Stance = { issueId: string; text: string; sourceName: string; sourceUrl: string; sourceDate: string; }; type Issue = { id: string; label: string }; const issues = stancesData.issues as Issue[]; const byCandidate = stancesData.candidates as Record<string, Stance[]>;
type PhotoRow = { src: string; credit: string; sourceUrl: string; license: string; author: string; crop?: string }; const portraits = photos.photos as Record<string, PhotoRow>;
export function stanceIssues(): Issue[] { return issues; }
export function portraitFor(candidateId: string): PhotoRow | null { return portraits[candidateId] ?? null; }
export function stancesFor(candidateId: string): Stance[] { return byCandidate[candidateId] ?? []; }

export function matchScore(candidateId: string, selected: readonly string[]): { enough: boolean; percent: number | null; rows: Array<Stance | { issueId: string; missing: true }> } { const rows = stancesFor(candidateId); if (rows.length === 0) return { enough: false, percent: null, rows: [] }; const picked = selected.length > 0 ? selected : issues.map((issue) => issue.id);
  const detail = picked.map((issueId) => rows.find((row) => row.issueId === issueId) ?? { issueId, missing: true as const }); const hits = detail.filter((row) => !("missing" in row)).length; return { enough: true, percent: Math.round((hits / picked.length) * 100), rows: detail }; }
export function allPortraits(): Array<[string, PhotoRow]> { return Object.entries(portraits); }
type StatewideSource = { name: string; url: string }; export type StatewideOfficial = { id: string; office: string; name: string; party: "Republican Party" | "Democratic Party"; term: string; note: string | null; officialSite: string; photo: { src: string; credit: string; sourceUrl: string; license: string } | null; sources: StatewideSource[]; };
export const KY_SENATORS = records.senators as readonly StatewideOfficial[]; export const KY_CONSTITUTIONAL_OFFICERS = records.officers.map(row => ({ ...row, photo: portraitFor(row.id) })) as readonly StatewideOfficial[];
export function kyStatewide(): { senators: readonly StatewideOfficial[]; officers: readonly StatewideOfficial[] } { return { senators: KY_SENATORS, officers: KY_CONSTITUTIONAL_OFFICERS }; }
type ProfileLink = { url: string; kind: "campaign" | "office"; sourceName: string; sourceUrl: string; sourceDate: string; }; type ProfileSource = { sourceName: string; sourceUrl: string; sourceDate: string; }; export type ProfileNote = ProfileSource & { text: string }; export type CareerEntry = ProfileNote & { startYear: number; endYear?: number; secondarySourceName?: string; secondarySourceUrl?: string; };
type PriorResult = ProfileSource & { year: number; office: string; election: "Primary" | "General" | "Special"; party?: string; outcome: "Won" | "Lost"; votes: number; totalVotes: number; }; export type SocialAccount = ProfileSource & { platform: string; url: string; kind: "campaign" | "office" };
export type ProfileVote = ProfileSource & { bill: string; date: string; vote: string; title: string; roll: number; lawUrl?: string; lawSigned?: string; }; export type KyProfile = { website: ProfileLink | null; bio: ProfileNote | null; endorsements: ProfileNote[]; votes: ProfileVote[]; career: CareerEntry[]; education: ProfileNote[]; results: PriorResult[]; social: SocialAccount[]; };
const empty: KyProfile = { website: null, bio: null, endorsements: [], votes: [], career: [], education: [], results: [], social: [] }; const byId = profilesData.candidates as Record<string, Partial<KyProfile>>; export const profileVoteSelection = { rule: profilesData.voteSelection, checkedOn: profilesData.checkedOn }; type Override = Partial<Record<keyof KyProfile, Record<string, unknown>>>;
const corrections = overrides.candidates as Record<string, Override>;

function corrected(candidateId: string, profile: KyProfile): KyProfile { const fixes = corrections[candidateId]; if (!fixes) return profile; const next: Record<string, unknown> = { ...profile }; for (const [field, patch] of Object.entries(fixes)) { const current = next[field];
    if (Array.isArray(current)) { const rows = [...current]; for (const [index, value] of Object.entries(patch ?? {})) { const at = Number(index); if (rows[at]) rows[at] = { ...rows[at], ...(value as object) }; } next[field] = rows; } else if (current && typeof current === "object") { next[field] = { ...current, ...patch }; } } return next as KyProfile; }
export function profileFor(candidateId: string): KyProfile { return corrected(candidateId, { ...empty, ...byId[candidateId] }); }

export function profileRecordDate(profile: KyProfile, extra: Array<string | null | undefined> = []): string | null { const dates = [ profile.bio?.sourceDate, profile.website?.sourceDate, ...profile.endorsements.map((item) => item.sourceDate), ...profile.votes.map((item) => item.sourceDate), ...profile.education.map((item) => item.sourceDate), ...profile.career.map((item) => item.sourceDate),
    ...profile.results.map((item) => item.sourceDate), ...profile.social.map((item) => item.sourceDate), ...extra, ].flatMap((value) => { const match = /^(\d{4}-\d{2}-\d{2})/.exec(value ?? ""); return match?.[1] ? [match[1]] : []; }); return dates.sort().at(-1) ?? null; }
function electionLabel(result: PriorResult): string { return `${result.office} ${result.election.toLowerCase()}${result.party ? ` (${result.party})` : ""}`; }
export function careerTimeline(profile: Pick<KyProfile, "career" | "results">): CareerEntry[] { const campaigns = profile.results.map((result) => ({ startYear: result.year, text: `${result.outcome} · ${electionLabel(result)}`, sourceName: result.sourceName, sourceUrl: result.sourceUrl, sourceDate: result.sourceDate })); return [...profile.career, ...campaigns].sort((a, b) => b.startYear - a.startYear); }
export function linkLabel(link: ProfileLink): string { return link.kind === "office" ? "Official site" : "Campaign site"; }
export function firstSentence(text: string): string { const abbreviation = /\b(?:[A-Z](?:\.[A-Z])+|Mr|Mrs|Ms|Dr|Sen|Rep|Gov|Jr|Sr|St|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.$/i; for (const match of text.matchAll(/[.!?](?=\s)/g)) { const end = match.index + 1; const sentence = text.slice(0, end); if (!abbreviation.test(sentence)) return sentence; } return text; }
export const RESULTS_VISIBLE: boolean = winners.display === true; type ResultsOptions = { visible?: boolean };
function visible(options?: ResultsOptions): boolean { return options?.visible ?? RESULTS_VISIBLE; }
function tokens(name: string): string[] { return name.toLowerCase().replace(/"[^"]*"/g, " ").replace(/[^a-z ]/g, " ").split(/\s+/).filter((word) => word.length > 1); }
export function isWinner(raceId: string, name: string, options?: ResultsOptions): boolean { if (!visible(options)) return false; const row = winners.winners.find((winner) => winner.raceId === raceId); if (!row) return false; const want = tokens(row.name); const have = tokens(name); return want.length > 0 && want.every((word) => have.includes(word)); }
export function winnerName(raceId: string, options?: ResultsOptions): string | null { if (!visible(options)) return null; return winners.winners.find((winner) => winner.raceId === raceId)?.name ?? null; }
export const RESULTS_SOURCE = { url: winners.sourceUrl, label: winners.sourceLabel } as const;
function normalize(text: string): string { return text.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim(); }
const LISTED = new Set(headlines.items.map((item) => normalize(item.title))); const REVEALING = /\b(rep\.?-elect|senator-elect|congressman-elect|congresswoman-elect|wins?|won|winner|victor(?:y|ies|ious)|defeats?|defeated|unseats?|flips?|flipped|concedes?|conceded|re-?elected|elected|cruise to|blue wave|red wave|blue splash|landslide)\b/i;
export function hidesHeadline(title: string, options?: ResultsOptions): boolean { if (visible(options)) return false; return LISTED.has(normalize(title)) || REVEALING.test(title); }
export function visibleNews<T extends { title: string }>(items: readonly T[], options?: ResultsOptions): T[] { return items.filter((item) => !hidesHeadline(item.title, options)); }
