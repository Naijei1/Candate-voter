import { escapeRegExp, raceTitle, lettersKey as nameKey, displayName, committeeTitle, shortMoney } from "@/lib/core/index";
import { default as calendar } from "../../../data/ky-election-calendar.json";
import { default as counties } from "../../../data/ky-counties.json";
import { dayLabel, calendarDay, longDayLabel } from "@/lib/format";
import { isWinner, RESULTS_VISIBLE, RESULTS_SOURCE, winnerName, stanceIssues, kyBallot, kyPerson, type KyPerson, profileFor, type CareerEntry, type KyProfile, type ProfileNote, portraitFor, stancesFor, type Stance, KY_BALLOT_SOURCES, kyStatewide, KY_RESULTS_SOURCE, generalResult, latestNews, latestPress, type NewsItem } from "@/lib/site/ky";
import { stateConfig, federalRaceIds, type StateConfig, isFederalRaceIdFor, type FullStateConfig, statePath } from "@/lib/states";
import { lastName, partyInfo, roleLine, type PartyInfo, type PartyKey, type IndexEntry } from "./nav";
import { default as filings } from "../../../data/ky-sos-filing-snapshot.json";
import { fundingFor, type FundingBreakdown, FUNDING_PARTS, type FundingPart } from "@/lib/finance/ingest";
import { default as feed } from "../../../data/ky-fec-feed-finance.json";
import { type ApiRepository } from "@/lib/api/http";
import { loadRaceIndex, logReadError, createDynamoRepository, runWithReadAbort } from "@/lib/data/repository";
import { houseContestJurisdiction, isBogusAtLargeContest, stateName, FORM2_SCOPE_NOTE, houseCoverageForRaces, raceHasCandidates, OFFICE_ORDER, loadPublicCandidates } from "@/lib/data/model";
import { type Race } from "@/lib/types";
import { stateMap } from "@/lib/geo/index";
import { cache } from "react";
import { sourceForFeed, type Side } from "@/lib/news/sources";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; type Photo = { src: string; small: string | null; credit: string; sourceUrl: string; license: string }; type Filing = { date: string; label: string; url: string; listUrl: string };
export type PersonView = { id: string; name: string; party: PartyInfo; role: string; writeIn: boolean; holdsOffice: boolean; raceId: string; photo: Photo | null; oneLine: string | null; website: { url: string; label: string } | null; filing: Filing | null; funding: FundingBreakdown | null; };
export type RaceView = { raceId: string; office: "senate" | "house"; district: string | null; title: string; runningFor: string; short: string; subtitle: string | null; note: string | null; people: PersonView[]; };
function raceShort(raceId: string): string { if (raceId.includes("-senate-")) return "Senate"; const district = raceId.slice(-2); return district === "00" ? "At-large" : `District ${Number(district)}`; }
function runningFor(raceId: string): string { if (raceId.includes("-senate-")) return "U.S. Senate"; const district = raceId.slice(-2); return district === "00" ? "U.S. House, at-large seat" : `U.S. House, District ${Number(district)}`; }
function pastTense(note: string): string { return note.replace(/\bis not a candidate\./, "did not run again.").replace(/\bis running for\b/, "ran for"); }

function subtitle(raceId: string, people: readonly KyPerson[], note: string | null): string | null { const holder = people.find((person) => person.holdsOffice); if (holder) return `Held by ${holder.name}, who is running again.`; if (!note) return "Open seat."; const past = pastTense(note);
  if (/lost the primary/.test(past)) return `No incumbent on the ballot. ${past}`; return `Open seat. ${past}`; }
function personOrder(a: KyPerson, b: KyPerson): number { const aw = a.role === "write-in" ? 1 : 0; const bw = b.role === "write-in" ? 1 : 0; if (aw !== bw) return aw - bw; return lastName(a.name).localeCompare(lastName(b.name)) || a.name.localeCompare(b.name); }

function filingFor(raceId: string, name: string): Filing | null { const row = filings.find((item) => item.raceId === raceId && nameKey(item.name) === nameKey(name)); if (!row) return null; const [month, day, year] = row.filed.split("/").map(Number); if (!month || !day || !year) return null;
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`; return { date, label: dayLabel(date), url: row.sourceUrl, listUrl: row.listUrl }; }
function photoFor(id: string): Photo | null { const row = portraitFor(id); if (!row) return null; return { src: row.src, small: row.src.replace(/\/([^/]+)\.jpg$/, "/sm/$1.webp"), credit: row.credit, sourceUrl: row.sourceUrl, license: row.license }; }
function hostLabel(url: string): string { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } }
const FEDERAL = /^U\.S\. (representative|senator)\b/i;

function cardLine(raceId: string, person: KyPerson, profile: KyProfile, filing: Filing | null): string | null { const career = profile.career.filter((entry) => !isCandidacy(entry)).sort((a, b) => b.startYear - a.startYear); const federal = career.find((entry) => FEDERAL.test(entry.text) && (entry.endYear == null || entry.endYear >= new Date().getFullYear()));
  const senate = raceId.includes("-senate-"); if (federal) { const title = federal.text.split(" · ")[0]; if (person.holdsOffice && /representative/i.test(title) === !senate) return `Has held this ${senate ? "Senate" : "House"} seat since ${federal.startYear}.`; return `${title} since ${federal.startYear}, running for ${senate ? "Senate" : "the House"}.`; }
  const checked = career.find((entry) => !CAMPAIGN_SOURCE.test(entry.sourceName) || isOfficialSource(entry.sourceName, entry.sourceUrl)); if (checked) return `${checked.text.replace(/\.$/, "")}, ${yearsLabel(checked)}.`; if (profile.bio) return profile.bio.text; if (filing) return `Filed to run on ${dayLabel(filing.date)}.`; return null; }

function view(raceId: string, person: KyPerson): PersonView { const profile = profileFor(person.id); const filing = filingFor(raceId, person.name); const party = partyInfo(person.role === "write-in" ? "Write-in" : person.party);
  return { id: person.id, name: person.name, party, role: roleLine(person.role === "write-in" ? "Write-in" : person.party), writeIn: person.role === "write-in", holdsOffice: person.holdsOffice, raceId, photo: photoFor(person.id), oneLine: cardLine(raceId, person, profile, filing),
    website: profile.website ? { url: profile.website.url, label: hostLabel(profile.website.url) } : null, filing, funding: fundingFor(person.fecCandidateId) }; }
function raceIdsFor(state: StateConfig = stateConfig()): string[] { return federalRaceIds(state); }

function raceView(raceId: string): RaceView | null { const race = kyBallot(raceId); if (!race) return null; const sorted = [...race.people].sort(personOrder); const senate = raceId.includes("-senate-");
  return { raceId, office: senate ? "senate" : "house", district: senate ? null : raceId.slice(-2), title: raceTitle(raceId), runningFor: runningFor(raceId), short: raceShort(raceId), subtitle: subtitle(raceId, race.people, race.note), note: race.note ? pastTense(race.note) : null, people: sorted.map((person) => view(raceId, person)) }; }
export function allRaces(state: StateConfig = stateConfig()): RaceView[] { return raceIdsFor(state).flatMap((raceId) => { const race = raceView(raceId); return race ? [race] : []; }); }
export function personView(id: string): (PersonView & { race: RaceView }) | null { const hit = kyPerson(id); if (!hit) return null; const race = raceView(hit.race.raceId); const person = race?.people.find((row) => row.id === hit.person.id); if (!race || !person) return null; return { ...person, race }; }
export function allPeople(): PersonView[] { return allRaces().flatMap((race) => race.people); }
export function mainRival(race: RaceView, id: string): PersonView | null { const others = race.people.filter((person) => person.id !== id); if (others.length === 0) return null; return [...others].sort((a, b) => (b.funding?.receipts ?? -1) - (a.funding?.receipts ?? -1))[0] ?? null; }
export function defaultPair(race: RaceView): [PersonView, PersonView] | null { const ranked = [...race.people].sort((a, b) => (b.funding?.receipts ?? -1) - (a.funding?.receipts ?? -1)); if (ranked.length < 2) return null; const pair = [ranked[0], ranked[1]]; pair.sort((a, b) => race.people.indexOf(a) - race.people.indexOf(b)); return [pair[0], pair[1]]; }
const OFFICIAL_SOURCE = /\b(clerk|congress legislators|house biography|official house website|house oversight|legislative research|secretary of state|federal election commission|fec\b|state board of elections|membership resolution)/i; const CAMPAIGN_SOURCE = /\bcampaign\b/i;
function isOfficialSource(name: string, url?: string): boolean { if (OFFICIAL_SOURCE.test(name)) return true; return Boolean(url && /(\.house\.gov|\.senate\.gov|legislature\.ky\.gov|sos\.ky\.gov|elect\.ky\.gov|fec\.gov)(\/|$)/.test(url)); }
function yearsLabel(entry: Pick<CareerEntry, "startYear" | "endYear">): string { return entry.endYear ? `${entry.startYear}–${entry.endYear}` : `since ${entry.startYear}`; }
type FactSource = { label: string; url: string }; type Fact = { term: string; text: string; muted?: string; hint?: string; sources: FactSource[] }; type ClaimGroup = { source: FactSource & { date: string | null }; items: Array<{ heading: string; tag?: string; text: string; parts?: Array<{ text: string; muted?: string }> }>; };
function isCandidacy(entry: CareerEntry): boolean { return /^(write-in )?candidate for\b/i.test(entry.text); }
function sourcesOf(note: ProfileNote & { secondarySourceName?: string; secondarySourceUrl?: string }): FactSource[] { const list: FactSource[] = [{ label: note.sourceName, url: note.sourceUrl }]; if (note.secondarySourceName && note.secondarySourceUrl) list.push({ label: note.secondarySourceName, url: note.secondarySourceUrl }); return list; }
function issueLabel(issueId: string): string { return stanceIssues().find((issue) => issue.id === issueId)?.label ?? issueId; }
export function isHouseVote(stance: Stance): boolean { return /roll call/i.test(stance.sourceName) || /clerk\.house\.gov\/Votes/i.test(stance.sourceUrl); }
export function voteChoice(text: string): string | null { const match = /\bvoted (yes|no|present)\b/i.exec(text); return match ? match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase() : null; }
type PersonRecord = { profile: KyProfile; facts: Fact[]; claims: ClaimGroup[]; missingIssues: string[]; stances: Stance[]; };

export function personRecord(person: PersonView): PersonRecord { const profile = profileFor(person.id); const stances = stancesFor(person.id); const facts: Fact[] = []; const claimItems: Array<{ source: FactSource & { date: string | null }; item: ClaimGroup["items"][number] }> = []; const bio = profile.bio;
  if (bio) { if (/^says\b/i.test(bio.text)) { claimItems.push({ source: { label: bio.sourceName, url: bio.sourceUrl, date: bio.sourceDate }, item: { heading: "About", text: bio.text } }); } else { facts.push({ term: "Biography", text: bio.text, sources: sourcesOf(bio) }); } }
  for (const stance of stances.filter(isHouseVote)) { facts.push({ term: `House vote: ${issueLabel(stance.issueId).toLowerCase()}`, text: stance.text, hint: voteChoice(stance.text) ? `Vote: ${voteChoice(stance.text)}` : undefined, sources: [{ label: stance.sourceName, url: stance.sourceUrl }], }); }
  const career = profile.career.filter((entry) => !isCandidacy(entry)); const campaignCareer = career.filter((entry) => CAMPAIGN_SOURCE.test(entry.sourceName) && !isOfficialSource(entry.sourceName, entry.sourceUrl)); const checkedCareer = career.filter((entry) => !campaignCareer.includes(entry)); const careerFacts = checkedCareer.filter((entry) => !entry.endYear);
  const serviceFacts = checkedCareer.filter((entry) => entry.endYear); for (const entry of careerFacts) facts.push({ term: "Career", text: entry.text, muted: `(${yearsLabel(entry)})`, sources: sourcesOf(entry) }); for (const entry of serviceFacts) facts.push({ term: "Public service", text: entry.text, muted: `(${yearsLabel(entry)})`, sources: sourcesOf(entry) });
  const campaignEducation = profile.education.filter((entry) => CAMPAIGN_SOURCE.test(entry.sourceName) && !isOfficialSource(entry.sourceName, entry.sourceUrl)); for (const entry of profile.education.filter((row) => !campaignEducation.includes(row))) { facts.push({ term: "Education", text: entry.text, sources: sourcesOf(entry) }); }
  const campaignRows = [...campaignCareer.sort((a, b) => b.startYear - a.startYear), ...campaignEducation]; if (campaignRows.length > 0) { const first = campaignRows[0];
    claimItems.push({ source: { label: first.sourceName, url: first.sourceUrl, date: first.sourceDate }, item: { heading: campaignEducation.length > 0 || campaignCareer.length > 0 ? "Career and education" : "Career", tag: "Campaign says", text: "",
        parts: campaignRows.map((row) => ({ text: row.text, muted: "startYear" in row ? `(${yearsLabel(row as CareerEntry)})` : undefined })) } }); } const issueOrder = stanceIssues().map((issue) => issue.id); const said = stances.filter((stance) => !isHouseVote(stance)).sort((a, b) => issueOrder.indexOf(a.issueId) - issueOrder.indexOf(b.issueId));
  for (const stance of said) { claimItems.push({ source: { label: stance.sourceName, url: stance.sourceUrl, date: stance.sourceDate }, item: { heading: issueLabel(stance.issueId), text: stance.text } }); } const claims: ClaimGroup[] = [];
  for (const { source, item } of claimItems) { const last = claims.at(-1); if (last && last.source.url === source.url) last.items.push(item); else claims.push({ source, items: [item] }); } const covered = new Set(stances.map((stance) => stance.issueId)); const missingIssues = stanceIssues().filter((issue) => !covered.has(issue.id)).map((issue) => issue.label);
  return { profile, facts, claims, missingIssues, stances }; }

export function backgroundParts(person: PersonView): Array<{ says: boolean; text: string; muted?: string }> { const profile = profileFor(person.id); const federal = (entry: CareerEntry) => (/^U\.S\. (representative|senator)\b/i.test(entry.text) ? 0 : 1);
  const career = profile.career.filter((entry) => !isCandidacy(entry)).sort((a, b) => federal(a) - federal(b) || b.startYear - a.startYear); const checked = career.filter((entry) => !CAMPAIGN_SOURCE.test(entry.sourceName) || isOfficialSource(entry.sourceName, entry.sourceUrl));
  if (checked.length > 0) { return checked.slice(0, 2).map((entry) => ({ says: false, text: entry.text, muted: `(${yearsLabel(entry)})` })); } const campaign = career.filter((entry) => !checked.includes(entry));
  if (campaign.length > 0) { return [...campaign].sort((a, b) => a.startYear - b.startYear).slice(0, 2).map((entry) => ({ says: true, text: entry.text, muted: `(${yearsLabel(entry)})` })); } if (profile.bio) return [{ says: false, text: profile.bio.text }]; return []; }
export function stanceFor(id: string, issueId: string): Stance | null { return stancesFor(id).find((stance) => stance.issueId === issueId) ?? null; }
type AskLink = { label: string; href: string }; type AskSource = { label: string; url: string };
type AskAnswer = { found: boolean; lead: [string, string?]; people?: Array<{ person: PersonView; status: string }>; groups?: Array<{ title: string; href: string; people: PersonView[] }>; stances?: Array<{ person: PersonView; text: string | null }>; bars?: Array<{ person: PersonView; value: number | null }>; sources: AskSource[]; next: AskLink[]; };
const ISSUE_WORDS: Array<[string, RegExp]> = [ ["health", /health|medicaid|medicare|insurance|\baca\b|hospital/], ["data", /data cent|utilit|electric|power bill|energy/], ["immigration", /immigra|border|deport|asylum/], ["debt", /national debt|federal debt|deficit/], ["cost", /cost of living|prices|inflation|afford|gas|fuel|cost/], ];
const FILINGS_SOURCES = (): AskSource[] => [ { label: `${stateConfig().filings.name}, candidate filings`, url: stateConfig().filings.href }, { label: "Clerk of the House, 2026 nominations", url: "https://clerk.house.gov/member_info/electionInfo/2026/120-nominations.pdf" }, ];
function racePath(race: RaceView): string { return `/races/${race.raceId}`; }
function comparePath(race: RaceView): string { const pair = defaultPair(race); return pair ? `/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}` : racePath(race); }
function nameWords(name: string): string { return name.toLowerCase().replace(/"[^"]*"/g, " ").replace(/\s+/g, " ").trim(); }
function fullNames(name: string): string[] { const stripped = nameWords(name); const last = lastName(name).toLowerCase(); const first = stripped.split(" ")[0]; const nickname = name.match(/"([^"]+)"/)?.[1]?.toLowerCase(); return [...new Set([name.toLowerCase().replace(/"/g, ""), stripped, `${first} ${last}`, ...(nickname ? [`${nickname} ${last}`] : [])])]; }
function fecSource(person: PersonView): AskSource { return { label: `${person.name}, FEC candidate totals`, url: `https://www.fec.gov/data/candidate/${person.funding?.candidateId ?? person.id}/` }; }

export function answerQuestion(raw: string): AskAnswer { const races = allRaces(); const state = stateConfig(); const people = races.flatMap((race) => race.people.map((person) => ({ person, race }))); const q = raw.toLowerCase().replace(/[’']/g, "'");
  const districtMatch = q.match(/(?:district|\bd|ky-?)\s*#?([1-9])\b/) ?? q.match(/\b([1-9])(?:st|nd|rd|th)\s+district/); const race = /senat/.test(q) ? (races.find((row) => row.office === "senate") ?? null) : districtMatch ? (races.find((row) => row.district && Number(row.district) === Number(districtMatch[1])) ?? null) : null;
  const mentions = (phrase: string) => new RegExp(`\\b${escapeRegExp(phrase)}\\b`).test(q); const byFullName = people.filter(({ person }) => fullNames(person.name).some(mentions)); const bySurname = people.filter(({ person }) => mentions(lastName(person.name).toLowerCase()) && !byFullName.some((row) => lastName(row.person.name) === lastName(person.name)));
  const surnameInRace = race ? bySurname.filter((row) => row.race.raceId === race.raceId) : []; const named = [...byFullName, ...(surnameInRace.length ? surnameInRace : bySurname)]; const shared = named.filter((row) => named.some((other) => other !== row && lastName(other.person.name) === lastName(row.person.name)));
  const county = [...counties].sort((a, b) => b.name.length - a.name.length).find((row) => new RegExp(`\\b${escapeRegExp(row.name.toLowerCase())}\\s+county\\b`).test(q)); const issueId = ISSUE_WORDS.find(([, words]) => words.test(q))?.[0];
  if (/where (do|can|should|will) i vote|where to vote|polling (place|location)|precinct|voting location|register to vote|am i registered/.test(q)) { return { found: false, lead: [`Look up where you vote on the ${state.voterInfo.label}.`, `The state of ${state.name} runs it.`],
      sources: [{ label: state.voterInfo.label, url: state.voterInfo.href }], next: [{ label: "My races", href: "/ballot" }] }; } if (shared.length > 0) { const surname = lastName(shared[0].person.name);
    return { found: false, lead: [`${shared.length} candidates are named ${surname}.`, "Ask again with a full name."], people: shared.map(({ person, race: home }) => ({ person, status: home.title })), sources: [], next: shared.map(({ person }) => ({ label: person.name, href: `/candidates/${person.id}` })) }; }
  if (/debate|transcript|speech|said in|town hall/.test(q)) { const target = race ?? named[0]?.race ?? null; return { found: false, lead: [`We have no debate transcripts or speech records${target ? ` for ${target.title}` : ""}.`, "We won’t summarize what a candidate said without a source."], sources: [], next: target ? [
            { label: "Their published positions", href: `${racePath(target)}?tab=issues` }, { label: "Statements on file", href: `${racePath(target)}?tab=news` }, ] : [{ label: "Search", href: "/search" }] }; } const asksResult = /\bwho\s+won\b|\bwinners?\b|\bwho\s+(?:is|was|got)\s+(?:the\s+)?elected\b|\bresults?\b/.test(q);
  if (asksResult && !RESULTS_VISIBLE) { return { found: false, lead: ["We don’t show winners yet.", "The state publishes the official results."], sources: [], next: [{ label: "See official results", href: state.results.official.href }] }; } if (asksResult) { const scope = race ? [race] : named[0] ? [named[0].race] : races;
    const won = scope.flatMap((row) => { const name = winnerName(row.raceId); const person = name ? row.people.find((item) => nameWords(item.name).includes(nameWords(name).split(" ").at(-1) ?? "")) : null; return person ? [{ race: row, person }] : []; }); const sources = [{ label: RESULTS_SOURCE.label, url: RESULTS_SOURCE.url }];
    if (won.length === 0) return { found: false, lead: ["No winner is marked for this race."], sources, next: [{ label: "My races", href: "/ballot" }] };
    if (won.length === 1) { return { found: true, lead: [`Won: ${won[0].person.name},`, `${won[0].race.title}.`], sources, next: [ { label: won[0].person.name, href: `/candidates/${won[0].person.id}` }, { label: won[0].race.title, href: racePath(won[0].race) }, ] }; }
    return { found: true, lead: [`Won, in ${won.length} ${state.name} races:`], people: won.map((row) => ({ person: row.person, status: `Won: ${row.race.title}` })), sources, next: [{ label: "My races", href: "/ballot" }] }; }
  if (/poll|ahead|leading|winning|odds/.test(q)) { return { found: false, lead: ["No qualifying polls are available", `for ${state.name}’s ${state.cycle} federal races, so we can’t say who is ahead.`], sources: [], next: [{ label: "My races", href: "/ballot" }] }; } if (county) {
    const districts = county.districts.map((code) => races.find((row) => row.district === code)).filter((row): row is RaceView => Boolean(row)); const scope = [races.find((row) => row.office === "senate"), ...districts].filter((row): row is RaceView => Boolean(row));
    return { found: true, lead: [ `${county.name} County votes in ${scope.length} federal races:`, `${scope.map((row) => row.title).join(" and ")}${districts.length > 1 ? ". The county is split, so your street address decides your House district" : ""}.`, ],
      groups: scope.map((row) => ({ title: row.title, href: racePath(row), people: row.people })), sources: [{ label: "Census Bureau, 120th Congress district files", url: county.districtSource }], next: [{ label: `Save ${county.name} County as my races`, href: `/ballot?county=${encodeURIComponent(county.name)}` }] }; } if (issueId && (named.length > 0 || race)) {
    const who = named.length > 0 ? named.map((row) => row.person) : race!.people; const label = (stanceIssues().find((issue) => issue.id === issueId)?.label ?? issueId).toLowerCase(); const rows = who.map((person) => ({ person, stance: stanceFor(person.id, issueId) })); const has = rows.filter((row) => row.stance); const target = named[0]?.race ?? race!;
    const lead: AskAnswer["lead"] = named.length === 1 ? rows[0].stance ? [`${named[0].person.name} on ${label}:`, rows[0].stance.text] : [`We have no sourced statement from ${named[0].person.name} on ${label}.`] : [`${has.length} of ${rows.length} candidates`, `have a sourced statement on ${label}.`];
    return { found: has.length > 0, lead, stances: named.length === 1 ? undefined : rows.map((row) => ({ person: row.person, text: row.stance?.text ?? null })), sources: has.map((row) => ({ label: `${row.stance!.sourceName}, ${dayLabel(row.stance!.sourceDate)}`, url: row.stance!.sourceUrl })),
      next: [{ label: `Compare ${target.title} candidates`, href: comparePath(target) }] }; } if (/rais|money|cash|spen|fund|donat|fec|dollar|\$/.test(q) && (named.length > 0 || race)) { if (named.length === 1 && !/each|all|every|who|most/.test(q)) { const { person, race: home } = named[0]; const funding = person.funding;
      const next = [{ label: `${home.title} campaign finance`, href: `${racePath(home)}?tab=money` }]; if (!funding || funding.status !== "ok" || funding.receipts == null) { return { found: false, lead: [`${person.name} has no campaign report on file with the FEC.`], sources: [], next }; }
      return { found: true, lead: [ `${person.name} raised ${shortMoney(funding.receipts)},`, `spent ${shortMoney(funding.disbursements ?? 0)} and had ${shortMoney(funding.cash ?? 0)} on hand${funding.coverageEnd ? ` through ${dayLabel(funding.coverageEnd)}` : ""}.`, ],
        sources: [fecSource(person)], next: [{ label: `Who gives to ${lastName(person.name)}`, href: `/finance/candidates/${person.id}` }, ...next] }; } const target = race ?? named[0].race; const key = /cash|left|bank/.test(q) ? "cash" : /spen/.test(q) ? "disbursements" : "receipts";
    const heading = { cash: "Cash on hand", disbursements: "Money spent", receipts: "Money raised" }[key]; const reported = target.people.filter((person) => person.funding?.status === "ok"); const end = reported.find((person) => person.funding?.coverageEnd)?.funding?.coverageEnd;
    return { found: reported.length > 0, lead: [`${heading} by each ${target.title} campaign,`, `as reported to the FEC${end ? ` through ${dayLabel(end)}` : ""}.`],
      bars: target.people.map((person) => ({ person, value: person.funding?.status === "ok" ? (person.funding[key] ?? null) : null })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1)), sources: reported.map(fecSource), next: [{ label: `${target.title} campaign finance`, href: `${racePath(target)}?tab=money` }] }; } if (race || named.length > 0) {
    if (named.length === 1 && !race && !/running|who|candidates/.test(q)) { const { person, race: home } = named[0]; const article = /nominee/.test(person.role) ? "the" : "a";
      return { found: true, lead: [person.name, `is ${article} ${article === "the" ? person.role : person.role.toLowerCase()} for ${home.title}.`], people: [{ person, status: person.role }], sources: [], next: [ { label: `${lastName(person.name)}’s profile`, href: `/candidates/${person.id}` },
          { label: `Everyone running for ${home.title}`, href: racePath(home) }, ] }; } const target = race ?? named[0].race; return { found: true, lead: [`${target.people.length} candidates are running for ${target.title}.`, target.subtitle ?? undefined], people: target.people.map((person) => ({ person, status: person.role })), sources: FILINGS_SOURCES(),
      next: [{ label: `Compare ${target.title} candidates`, href: comparePath(target) }] }; } if (/when|date|certif|count|jan|sworn|term/.test(q)) { const general = calendar.find((row) => row.label === "General election"); const certify = calendar.find((row) => /certification/i.test(row.label)); const terms = calendar.find((row) => /term/i.test(row.label));
    const parts = [ certify ? `The deadline to certify the count was ${dayLabel(certify.date)}.` : null, terms ? `New terms begin ${dayLabel(terms.date)}.` : null, "We don’t show vote counts; the state publishes them.", ].filter(Boolean);
    return { found: true, lead: [`${state.name} voted on ${dayLabel(general?.date ?? state.generalElection)}.`, parts.join(" ")], sources: general ? [{ label: `${general.sourceName}, ${state.cycle} calendar`, url: general.sourceUrl }] : [], next: [{ label: "See official results", href: state.results.official.href }] }; }
  return { found: false, lead: ["We don’t have a sourced answer to that.", `Ask about a ${state.name} Senate or House race: who is running, money raised, where a candidate stands, or your county.`], sources: [], next: [] }; }
export function raceQuestions(race: RaceView): string[] { const name = race.office === "senate" ? "Senate" : race.short; return [`Where do the ${name} candidates stand on health care?`, `How much has each ${name} candidate raised?`]; }
type ElectionStatus = { over: boolean; day: string; text: string };

export function electionStatus(state: StateConfig = stateConfig(), now: Date = new Date()): ElectionStatus { const today = calendarDay(now, state.displayTimeZone); const day = longDayLabel(state.generalElection); if (today > state.generalElection) return { over: true, day, text: `${state.name}’s general election was ${day}. It is over.` };
  if (today === state.generalElection) return { over: false, day, text: `Today is election day in ${state.name}: ${day}.` }; return { over: false, day, text: `${state.name}’s general election is ${day}.` }; }

function latestFiling() { const rows = feed.reports.filter((report) => report.receiptDate && report.sourceUrl && kyPerson(report.candidateId)).sort((a, b) => b.receiptDate.localeCompare(a.receiptDate) || b.fileNumber.localeCompare(a.fileNumber)); const report = rows[0]; if (!report) return null; const hit = kyPerson(report.candidateId);
  return hit ? { report, person: hit.person, raceId: hit.race.raceId } : null; }
type FederalCandidate = { id: string; name: string; party: string; writeIn: boolean; fecUrl: string | null; }; export type FederalRace = { raceId: string; office: "senate" | "house"; district: string | null; title: string; candidates: FederalCandidate[]; sourceUrl: string | null; empty: boolean; };
export type FederalRecords = { status: "ok"; races: FederalRace[]; refreshedAt: string | null } | { status: "missing" }; const READ_BUDGET_MS = 4_000;
export function federalRaceTitle(race: Pick<Race, "office" | "district">, stateName: string): string { if (race.office === "senate") return `U.S. Senate, ${stateName}`; const district = race.district ?? "00"; return district === "00" ? `U.S. House at-large, ${stateName}` : `U.S. House District ${Number(district)}, ${stateName}`; }
function raceOrder(a: FederalRace, b: FederalRace): number { if (a.office !== b.office) return a.office === "senate" ? -1 : 1; return (a.district ?? "").localeCompare(b.district ?? ""); }

export async function federalRecordsFor(state: StateConfig, options: { repository?: ApiRepository; cycle?: number; budgetMs?: number } = {}): Promise<FederalRecords> { if (!options.repository && process.env.NEXT_PHASE === "phase-production-build") return { status: "missing" }; const cycle = options.cycle ?? state.cycle; const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.budgetMs ?? READ_BUDGET_MS); try { return await runWithReadAbort(controller.signal, async () => { const repo = options.repository ?? createDynamoRepository(); const index = await loadRaceIndex(repo, [cycle], { state: state.code });
      const listed = index.filter((race) => (race.office === "senate" || race.office === "house") && isFederalRaceIdFor(state, race.raceId)); const races = await Promise.all(listed.map(async (race): Promise<FederalRace> => { const people = race.empty ? [] : await loadPublicCandidates(repo, race.raceId);
          return { raceId: race.raceId, office: race.office as "senate" | "house", district: race.office === "house" ? race.district ?? "00" : null, title: federalRaceTitle(race, state.name), candidates: people.map((person) => ({ id: person.candidateId, name: person.displayName,
              party: person.partyLabel, writeIn: person.writeIn, fecUrl: person.sourceUrl && /^https:\/\//.test(person.sourceUrl) ? person.sourceUrl : null })), sourceUrl: race.sourceUrl, empty: people.length === 0 }; })); const watermark = await repo.getWatermark().catch(() => null);
      return { status: "ok" as const, races: races.sort(raceOrder), refreshedAt: watermark?.updatedAt ?? null }; }); } catch (error) { logReadError("federalRecordsFor", error); return { status: "missing" }; } finally { clearTimeout(timer); } }

export async function federalRaceFor(state: StateConfig, raceId: string, repository?: ApiRepository): Promise<FederalRace | null | "missing"> { const cycle = Number(raceId.slice(0, 4)); const records = await federalRecordsFor(state, { repository, cycle });
  if (records.status === "missing") return "missing"; return records.races.find((race) => race.raceId === raceId) ?? null; }
type TimelineItem = { date: string; text: string; sourceName: string; sourceUrl: string };
function periodLabel(start: string, end: string): string { const [, sm, sd] = start.split("-").map(Number); const [, em, ed] = end.split("-").map(Number); return sm === em ? `${MONTHS[sm - 1]} ${sd}–${ed}` : `${MONTHS[sm - 1]} ${sd}–${MONTHS[em - 1]} ${ed}`; }
function possessive(name: string): string { return name.endsWith("s") ? `${name}’` : `${name}’s`; }

export function raceTimeline(race: RaceView): TimelineItem[] { const items: TimelineItem[] = []; const state = stateConfig(); for (const person of race.people) { const fecId = person.funding?.candidateId ?? person.id;
    const latest = feed.reports.filter((report) => report.candidateId === fecId && report.receiptDate && report.sourceUrl).sort((a, b) => (b.receiptDate ?? "").localeCompare(a.receiptDate ?? ""))[0];
    if (latest) { items.push({ date: latest.receiptDate!.slice(0, 10), text: `${possessive(person.name)} campaign filed its ${periodLabel(latest.start, latest.end)} finance report.`, sourceName: "New FEC report", sourceUrl: latest.sourceUrl }); }
    if (person.filing) { items.push({ date: person.filing.date, text: `${person.name} filed to run.`, sourceName: state.filings.name, sourceUrl: person.filing.url }); } for (const endorsement of profileFor(person.id).endorsements) { if (!endorsement.sourceDate || !endorsement.sourceUrl) continue;
      items.push({ date: endorsement.sourceDate.slice(0, 10), text: `${person.name}: ${endorsement.text}`, sourceName: endorsement.sourceName, sourceUrl: endorsement.sourceUrl }); } } const note = race.note;
  if (note && !/primary/.test(note) && !race.people.some((person) => person.holdsOffice)) { items.push({ date: "2026-10-08", text: note, sourceName: "Clerk of the House", sourceUrl: KY_BALLOT_SOURCES[1].url }); } const general = generalResult(race.raceId);
  if (general?.status === "certified") { items.push({ date: general.certificationDate, text: "General election certified.", sourceName: KY_RESULTS_SOURCE, sourceUrl: general.sourceUrl }); } return items.filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date)).sort((a, b) => b.date.localeCompare(a.date) || a.text.localeCompare(b.text)); }
type OutsideRow = { person: PersonView; support: number; oppose: number; sourceUrl: string };

export function outsideSpending(race: RaceView): OutsideRow[] { return race.people.flatMap((person) => { const fecId = person.funding?.candidateId ?? person.id; const row = feed.outside.find((item) => item.candidateId === fecId);
    return row && (row.support > 0 || row.oppose > 0) ? [{ person, support: row.support, oppose: row.oppose, sourceUrl: row.sourceUrl }] : []; }); }
export function outsideFor(person: PersonView): OutsideRow | null { const fecId = person.funding?.candidateId ?? person.id; const row = feed.outside.find((item) => item.candidateId === fecId); return row && (row.support > 0 || row.oppose > 0) ? { person, support: row.support, oppose: row.oppose, sourceUrl: row.sourceUrl } : null; }
const LEGISLATURE = /\b(Kentucky (?:State )?Senate|Kentucky House|General Assembly|state legislature|state senate|state house)\b/i;

export function recordNote(person: PersonView): string { const service = profileFor(person.id).career.find((entry) => LEGISLATURE.test(entry.text)); if (service) { const years = service.endYear ? ` (${service.startYear}–${service.endYear})` : ""; return `Served in the ${stateConfig().name} legislature${years}. State votes are not in our records yet.`; }
  return "No legislative voting record in our records."; }
type ShortLine = { short: string; cut: boolean; full: string; }; const TARGET_WORDS = 14; const MAX_WORDS = 20; const MIN_WORDS = 4; const CONTEXT = /^(?:at|in|during|on)\b.{0,80}?,\s+(said|says)\b/i; const OPENER = /^(?:as|at|in|during|after|before|on|for|with|under|while|since)\b/i;
const BOUNDARY = /(;\s+|,\s+(?:and that|and|but|or|which|with|while|so)\s+|,\s+|\s+(?:and that|so that|so|before|because|while|after|until|which)\s+)/g; const ITEM = "(?!(?:including|especially|not|such|and|or)\\b)[\\w'’$-]+(?:\\s+[\\w'’$-]+){0,2}"; const MIDDLE = "(?!(?!housing|spending|funding|building|training)[a-z]+ing\\b)" + ITEM;
const SERIES = new RegExp(`\\b${ITEM},\\s+(?:${MIDDLE},\\s+)+(?:and|or)\\s+(?!that\\b)[\\w'’$-]+`, "g"); const VERB = "(?:is|are|was|were|will|would|has|have|had|remains?|should|must|can|could|may|might)\\b"; const PREDICATE = new RegExp(`^${VERB}`, "i");
const APPOSITIVE = new RegExp(`^(?:especially|including|particularly|notably|such as|like|which|who|whose)\\b[^;]*?,\\s+${VERB}`, "i"); const DANGLING = /\b(?:the|a|an|of|to|for|in|on|at|by|with|and|or|but|his|her|their|its|our|that|this|these|those|more|most|very)$/i;
function words(text: string): number { return text.trim().split(/\s+/).filter(Boolean).length; }
function sentenceEnd(text: string): number | null { const abbreviation = /\b(?:[A-Z](?:\.[A-Z])+|U\.S|Mr|Mrs|Ms|Dr|Sen|Rep|Gov|Jr|Sr|St|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.$/; for (const match of text.matchAll(/[.!?](?=\s+[A-Z"“])/g)) { const end = match.index + 1; if (!abbreviation.test(text.slice(0, end))) return end; } return null; }
function withoutContext(text: string): string { const match = CONTEXT.exec(text); if (!match) return text; const rest = text.slice(match[0].length - match[1].length); return rest.charAt(0).toUpperCase() + rest.slice(1); }

export function shortLine(text: string): ShortLine { const full = text.trim(); const body = withoutContext(full); const stripped = body.replace(/[.!?]$/, ""); if (words(body) <= TARGET_WORDS && sentenceEnd(body) == null) { return { short: stripped, cut: body !== full, full }; } const end = sentenceEnd(body);
  const first = end != null ? body.slice(0, end).replace(/[.!?]$/, "") : stripped; if (words(first) <= TARGET_WORDS) return { short: first, cut: true, full }; const series = [...first.matchAll(SERIES)].map((match) => [match.index, match.index + match[0].length] as const); const cuts: string[] = []; let firstComma = true; let aside = false;
  for (const match of first.matchAll(BOUNDARY)) { const head = first.slice(0, match.index).trim(); const isComma = match[0].trimStart().startsWith(","); const opener = isComma && firstComma && OPENER.test(head); if (isComma) firstComma = false; if (opener) continue; if (series.some(([start, end]) => match.index >= start && match.index < end)) continue;
    if (aside) { if (isComma) aside = false; continue; } const rest = first.slice(match.index + match[0].length); if (isComma && /^not\s/i.test(rest)) { aside = true; continue; } const tail = first.slice(match.index).replace(/^[,;]?\s+/, ""); if (PREDICATE.test(rest) || (isComma && APPOSITIVE.test(tail))) continue;
    if (words(head) < MIN_WORDS || DANGLING.test(head)) continue; cuts.push(head.replace(/[,;:]$/, "")); } const fitting = cuts.find((head) => words(head) <= TARGET_WORDS); if (fitting) return { short: fitting, cut: true, full }; const longer = cuts.find((head) => words(head) <= MAX_WORDS); if (longer) return { short: longer, cut: true, full };
  return { short: first, cut: first !== stripped || body !== full, full }; }
export function splitSentence(text: string): [string, string] { const full = text.trim(); const end = sentenceEnd(full); if (end == null) return [full, ""]; return [full.slice(0, end), full.slice(end)]; }
export type HomePerson = { id: string; name: string; last: string; party: PartyKey; partyTag: string; photo: string | null; won: boolean; href: string; };
function homePerson(person: PersonView): HomePerson { return { id: person.id, name: person.name, last: lastName(person.name), party: person.party.key, partyTag: person.party.tag, photo: person.photo?.small ?? person.photo?.src ?? null, won: isWinner(person.raceId, person.name), href: `/candidates/${person.id}` }; }
function partyFill(key: PartyKey): "rep" | "dem" | "oth" { return key === "rep" || key === "dem" ? key : "oth"; }
function winnerParty(race: RaceView): PartyKey | null { return race.people.find((person) => isWinner(race.raceId, person.name))?.party.key ?? null; }
export type MapDistrict = { code: string; number: number; d: string; labelX: number; labelY: number; small: boolean; fill: "rep" | "dem" | "oth" | null; raceId: string | null; title: string; people: HomePerson[]; };
export type MapOfficer = { id: string; office: string; name: string; party: PartyKey; partyTag: string; photo: string | null; term: string; site: string }; type MapCounty = { fips: string; name: string; d: string; districts: number[]; clerkUrl: string | null };

export type ElectionMapData = { state: { code: string; name: string; href: string; houseDistricts: number; counties: number; cycle: number }; districtViewBox: string; districts: MapDistrict[];
  senate: { raceId: string; title: string; subtitle: string | null; people: HomePerson[]; fill: "rep" | "dem" | "oth" | null } | null; senators: MapOfficer[]; officers: MapOfficer[]; countyViewBox: string; counties: MapCounty[]; };
function officer(row: ReturnType<typeof kyStatewide>["officers"][number]): MapOfficer { const party = partyInfo(row.party); return { id: row.id, office: row.office, name: row.name, party: party.key, partyTag: party.tag, photo: row.photo?.src ?? null, term: row.term, site: row.officialSite }; }

export function electionMapData(state: FullStateConfig = stateConfig()): ElectionMapData { const map = stateMap(state.code); const races = allRaces(state); const house = races.filter((race) => race.office === "house"); const senateRace = races.find((race) => race.office === "senate") ?? null; const compact = new Set<string>(state.mapHints.compactLabelDistricts);
  const statewide = kyStatewide(); return { state: { code: state.code, name: state.name, href: `/states/${state.slug}`, houseDistricts: state.houseDistricts, counties: map.counties.length, cycle: state.cycle }, districtViewBox: map.districtViewBox, districts: map.districts.map((district) => {
      const race = house.find((item) => item.district === district.code) ?? null; const party = race ? winnerParty(race) : null;
      return { ...district, small: compact.has(district.code), fill: party ? partyFill(party) : null, raceId: race?.raceId ?? null, title: race?.title ?? `U.S. House District ${district.number}`, people: race ? race.people.map(homePerson) : [] };
    }), senate: senateRace ? { raceId: senateRace.raceId, title: senateRace.title, subtitle: senateRace.subtitle, people: senateRace.people.map(homePerson), fill: winnerParty(senateRace) ? partyFill(winnerParty(senateRace)!) : null } : null, senators: statewide.senators.map(officer),
    officers: statewide.officers.map(officer), countyViewBox: map.viewBox, counties: map.counties.map(({ fips, name, d, districts, clerkUrl }) => ({ fips, name, d, districts, clerkUrl })) }; }
type MoneyTotals = { raised: number; spent: number; cash: number; outside: number; outsideCandidates: number; campaigns: number; through: string | null; };
function funded(people: readonly PersonView[]): PersonView[] { return people.filter((person) => person.funding?.status === "ok" && (person.funding.receipts ?? 0) > 0); }

export function moneyTotals(): MoneyTotals { const rows = allPeople(); const people = funded(rows); const outside = outsideRows(rows); const total = (key: "receipts" | "disbursements" | "cash") => people.reduce((sum, person) => sum + (person.funding?.[key] ?? 0), 0);
  const ends = people.map((person) => person.funding?.coverageEnd).filter((value): value is string => Boolean(value)).sort();
  return { raised: total("receipts"), spent: total("disbursements"), cash: total("cash"), outside: outside.reduce((sum, row) => sum + row.support + row.oppose, 0), outsideCandidates: outside.length, campaigns: people.length, through: ends.at(-1) ?? null }; }
type DonorSlice = { key: FundingPart; label: string; amount: number; share: number };

export function donorMix(): DonorSlice[] { const people = funded(allPeople()); const totals = FUNDING_PARTS.map((part) => ({ part, amount: people.reduce((sum, person) => sum + Math.max(0, person.funding?.[part.key] ?? 0), 0) })); const all = totals.reduce((sum, row) => sum + row.amount, 0) || 1;
  return totals.map(({ part, amount }) => ({ key: part.key, label: part.label, amount, share: amount / all })); }
type SpendRow = { person: HomePerson; raised: number; spent: number; cash: number };
export function raisedVsSpent(race: RaceView): SpendRow[] { return funded(race.people).sort((a, b) => (b.funding?.receipts ?? 0) - (a.funding?.receipts ?? 0)).slice(0, 2) .map((person) => ({ person: homePerson(person), raised: person.funding?.receipts ?? 0, spent: person.funding?.disbursements ?? 0, cash: person.funding?.cash ?? 0 })); }
type OutsideLine = { person: HomePerson; race: string; support: number; oppose: number; sourceUrl: string };
function outsideRows(people: PersonView[]) { return people.map(outsideFor).filter((row): row is OutsideRow => row != null); }
function financeRows() { const races = allRaces(); return { people: races.flatMap(race => race.people), labels: new Map(races.map(race => [race.raceId, race.short])) }; }
export function topOutside(limit = 3): OutsideLine[] { return rankedOutside(financeRows(), limit); }

function rankedOutside({ people, labels: races }: ReturnType<typeof financeRows>, limit: number): OutsideLine[] { return outsideRows(people).sort((a, b) => b.support + b.oppose - (a.support + a.oppose)).slice(0, limit)
    .map((row) => ({ person: homePerson(row.person), race: races.get(row.person.raceId) ?? "", support: row.support, oppose: row.oppose, sourceUrl: row.sourceUrl })); }
export type TickerItem = { key: string; name: string; party: PartyKey; race: string; text: string };

export function moneyTicker(): TickerItem[] { const rows = financeRows(); const races = rows.labels; const campaigns = funded(rows.people).sort((a, b) => (b.funding?.receipts ?? 0) - (a.funding?.receipts ?? 0)).map((person) => ({ key: `c-${person.id}`, name: person.name, party: person.party.key, race: races.get(person.raceId) ?? "",
      text: `raised ${shortMoney(person.funding?.receipts ?? 0)} · cash on hand ${shortMoney(person.funding?.cash ?? 0)}` }));
  const outside = rankedOutside(rows, 4).map((row) => ({ key: `o-${row.person.id}`, name: row.person.name, party: row.person.party, race: row.race, text: `outside groups: ${shortMoney(row.support)} for, ${shortMoney(row.oppose)} against` })); return [...campaigns, ...outside]; }
export type WatchCard = { raceId: string; title: string; tag: string; pair: [HomePerson, HomePerson]; reason: string; raised: number; candidates: number; };
function openSeat(race: RaceView): boolean { return !race.people.some((person) => person.holdsOffice); }

export function racesToWatch(state: StateConfig = stateConfig()): WatchCard[] { return allRaces(state).flatMap((race) => { const pair = defaultPair(race); if (!pair) return []; const raised = funded(race.people).reduce((sum, person) => sum + (person.funding?.receipts ?? 0), 0);
      const outside = race.people.map(outsideFor).reduce((sum, row) => sum + (row ? row.support + row.oppose : 0), 0); const holder = race.people.find((person) => person.holdsOffice); const parts = [openSeat(race) ? (race.note ?? "Open seat.") : `${holder?.name ?? "The incumbent"} ran again.`, `Candidates raised ${shortMoney(raised)}.`];
      if (outside > 0) parts.push(`Outside groups spent ${shortMoney(outside)}.`); return [ { raceId: race.raceId, title: race.title, tag: openSeat(race) ? "Open seat" : "Incumbent ran", pair: [homePerson(pair[0]), homePerson(pair[1])] as [HomePerson, HomePerson], reason: parts.join(" "), raised, candidates: race.people.length }, ];
    }).sort((a, b) => Number(b.tag === "Open seat") - Number(a.tag === "Open seat") || b.raised - a.raised); }
export type CompareSide = { text: string; full: string; source: { label: string; url: string } } | null;
function side(personId: string, issueId: string): CompareSide { const stance = stancesFor(personId).find((row) => row.issueId === issueId); if (!stance) return null; return { text: shortLine(stance.text).short, full: stance.text, source: { label: stance.sourceName, url: stance.sourceUrl } }; }
function withSite(person: PersonView): HomePerson & { site: string | null } { return { ...homePerson(person), site: profileFor(person.id).website?.url ?? null }; }
export type CompareRace = { raceId: string; title: string; people: Array<HomePerson & { site: string | null }>; stances: Record<string, Record<string, CompareSide>> };

export function compareRaces(state: StateConfig = stateConfig()): { issues: Array<{ id: string; label: string }>; races: CompareRace[] } { const issues = stanceIssues(); const races = allRaces(state).filter((race) => race.people.length >= 2).map((race) => { const pair = defaultPair(race);
      const ordered = pair ? [...pair, ...race.people.filter((person) => person.id !== pair[0].id && person.id !== pair[1].id)] : race.people;
      return { raceId: race.raceId, title: race.title, people: ordered.map(withSite), stances: Object.fromEntries(ordered.map((person) => [person.id, Object.fromEntries(issues.map((issue) => [issue.id, side(person.id, issue.id)]))])) }; }); return { issues: issues.map(({ id, label }) => ({ id, label })), races }; }
export type ZipRace = { raceId: string; title: string; people: Array<{ name: string; partyTag: string; won: boolean }> };
export function zipRaceIndex(state: StateConfig = stateConfig()): Record<string, ZipRace> { return Object.fromEntries(allRaces(state).map((race) => [ race.raceId, { raceId: race.raceId, title: race.title, people: race.people.map((person) => ({ name: person.name, partyTag: person.party.tag, won: isWinner(race.raceId, person.name) })) }, ])); }
type AlertExample = { kind: string; text: string; date: string | null; href: string };
export function alertExamples(): AlertExample[] { const filing = latestFiling(); const rows: AlertExample[] = []; if (filing) { rows.push({ kind: "New FEC report", text: `${filing.person.name} filed a campaign finance report.`, date: dayLabel(filing.report.receiptDate.slice(0, 10)), href: `/races/${filing.raceId}?tab=money` }); } return rows; }
export const loadRace = cache(raceView); export const loadPerson = cache(personView);

export function periodLong(start: string, end: string): string { const [sy, sm, sd] = start.split("-").map(Number); const [ey, em, ed] = end.split("-").map(Number); if (sy === ey && sm === em) return `${MONTHS[sm - 1]} ${sd}–${ed}, ${ey}`; if (sy === ey) return `${MONTHS[sm - 1]} ${sd} – ${MONTHS[em - 1]} ${ed}, ${ey}`;
  return `${MONTHS[sm - 1]} ${sd}, ${sy} – ${MONTHS[em - 1]} ${ed}, ${ey}`; }
function fecId(person: PersonView): string { return person.funding?.candidateId ?? person.id; }
export function campaignCommittee(person: PersonView): { committeeId: string; name: string; sourceUrl: string } | null { const row = feed.committees.find((item) => item.candidateId === fecId(person)); return row ? { committeeId: row.committeeId, name: committeeTitle(row.name), sourceUrl: row.sourceUrl } : null; }
type ReportRow = { start: string; end: string; receipts: number; fileNumber: string; sourceUrl: string; receiptDate: string | null };

export function reportsFor(person: PersonView): ReportRow[] { const periods = new Map<string, ReportRow>(); for (const report of feed.reports) { if (report.candidateId !== fecId(person) || report.receipts == null) continue; const key = `${report.start}:${report.end}`; const previous = periods.get(key);
    if (previous && (previous.receiptDate ?? "") > (report.receiptDate ?? "")) continue; periods.set(key, { start: report.start, end: report.end, receipts: report.receipts, fileNumber: report.fileNumber, sourceUrl: report.sourceUrl, receiptDate: report.receiptDate ?? null }); } return [...periods.values()].sort((a, b) => a.end.localeCompare(b.end)); }
export type GiftRow = { name: string; short: string; committeeId: string | null; total: number };

export function latestGifts(person: PersonView): { start: string; end: string; sourceUrl: string; fileNumber: string | null; rows: GiftRow[] } | null { const report = feed.contributions.filter((row) => row.candidateId === fecId(person)).sort((a, b) => b.end.localeCompare(a.end))[0]; if (!report || report.committees.length === 0) return null;
  const fileNumber = /\/(\d+)\.fec$/.exec(report.dataUrl ?? "")?.[1] ?? null; return { start: report.start, end: report.end, sourceUrl: report.sourceUrl, fileNumber, rows: [...report.committees].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).map((row) => { const name = displayName(row.name);
        return { name, short: name.split(" (")[0].trim(), committeeId: row.committeeId, total: row.total }; }) }; }
type PacGift = { candidateId: string; start: string; end: string; total: number; sourceUrl: string }; type Pac = { committeeId: string; name: string; gifts: PacGift[]; total: number };
let cachedPacs: Pac[] | null = null;

export function pacs(): Pac[] { if (cachedPacs) return cachedPacs; const byId = new Map<string, Pac>(); for (const report of feed.contributions) { for (const row of report.committees) { if (!row.committeeId) continue; const pac = byId.get(row.committeeId) ?? { committeeId: row.committeeId, name: displayName(row.name), gifts: [], total: 0 };
      pac.gifts.push({ candidateId: report.candidateId, start: report.start, end: report.end, total: row.total, sourceUrl: report.sourceUrl }); pac.total += row.total; byId.set(row.committeeId, pac); } } cachedPacs = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name)); return cachedPacs; }
export function pacFor(committeeId: string): Pac | null { return pacs().find((pac) => pac.committeeId === committeeId) ?? null; }
export function pacPath(committeeId: string | null): string | null { return committeeId && pacFor(committeeId) ? `/finance/committees/${committeeId}` : null; }
export function committeeOwner(committeeId: string): string | null { return feed.committees.find((row) => row.committeeId === committeeId)?.candidateId ?? null; }
const countyTitles = new Set((counties as Array<{ name: string }>).map((row) => `${row.name.toLowerCase()} county`));
export function isDistrictPage(title: string): boolean { return countyTitles.has(title.trim().toLowerCase()); }
type NewsKind = "stmt" | "rpt" | "opinion"; export type FeedItem = NewsItem & { kind: NewsKind; kindLabel: "Statement" | "Reporting" | "Commentary"; cats: string[]; races: Array<{ raceId: string; short: string }>; };

const TOPICS: Array<[string, RegExp]> = [ ["finance", /\b(raised|fundrais\w*|campaign finance|spent|spending|donor|money|FEC)\b/i], ["pac", /\b(PACs?|super PAC|outside (?:group|spending))\b/i], ["polls", /\bpolls?\b|\bpolling\b|\bsurvey\b/i], ["debates", /\bdebates?\b|\bforum\b/i],
  ["measures", /\b(amendment|ballot measure|ballot question)\b/i], ["deadlines", /\b(deadline|early voting|register|registration|absentee|polls open)\b/i], ];
export const NEWS_TOPICS = [ { id: "statements", label: "Candidate statements" }, { id: "finance", label: "Campaign finance" }, { id: "pac", label: "PAC activity" }, { id: "polls", label: "Polls" }, { id: "debates", label: "Debates" }, { id: "measures", label: "Ballot measures" }, { id: "deadlines", label: "Election deadlines" }, ] as const;

function classify(item: NewsItem, press: boolean): FeedItem { const commentary = !press && /^commentary:\s*/i.test(item.title); const kind: NewsKind = press ? "stmt" : commentary ? "opinion" : "rpt"; const cats = TOPICS.filter(([, pattern]) => pattern.test(item.title)).map(([id]) => id); if (press) cats.unshift("statements");
  return { ...item, title: commentary ? item.title.replace(/^commentary:\s*/i, "") : item.title, kind, kindLabel: kind === "stmt" ? "Statement" : kind === "opinion" ? "Commentary" : "Reporting", cats, races: relatedRaces(item) }; }
function relatedRaces(item: NewsItem): FeedItem["races"] { const ids = new Set(item.raceIds); for (const id of item.personIds) { const race = kyPerson(id)?.race.raceId; if (race) ids.add(race); } return [...ids].sort().map((raceId) => ({ raceId, short: raceShort(raceId) })); }
export async function newsFeed(): Promise<FeedItem[]> { const [reporting, press] = await Promise.all([latestNews(40), latestPress(20)]); return [...reporting.map((item) => classify(item, false)), ...press.map((item) => classify(item, true))].sort( (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)); }
export type FeedLean = { side: Side | "official"; label: string };
export function feedLean(item: Pick<NewsItem, "sourceUrl">): FeedLean { const source = sourceForFeed(item.sourceUrl); if (!source) return { side: "official", label: "Official statement" }; return { side: source.side, label: source.lean }; }
export type FeedLevel = "federal" | "state" | "local";
export function feedLevel(item: Pick<FeedItem, "races" | "kind">): FeedLevel { return item.races.length > 0 || item.kind === "stmt" ? "federal" : "state"; }
export async function newsForPerson(id: string): Promise<FeedItem[]> { return (await newsFeed()).filter((item) => item.personIds.includes(id)); }
export async function newsForRace(raceId: string, personIds: readonly string[]): Promise<FeedItem[]> { const feed = await newsFeed(); return feed.filter((item) => item.raceIds.includes(raceId) || item.personIds.some((id) => personIds.includes(id))); }

const PAGES: IndexEntry[] = [ { g: "Pages", t: "My races", s: "Pick your county", h: "/ballot", i: "ballot" }, { g: "Pages", t: "News", s: "What candidates said and news reports", h: "/news", i: "news" },
  { g: "Pages", t: "Finances", s: "Who gives to each campaign", h: "/finance", i: "money" }, { g: "Pages", t: "AI Tool", s: "Answers from our records", h: "/ask", i: "ask" }, { g: "Pages", t: "Who holds office now", s: "Kentucky members of Congress", h: "/officeholders", i: "building" },
  { g: "Pages", t: "History: presidents and Congress", s: "Every president, vice president and Congress since 1789", h: "/history", i: "building" }, { g: "Pages", t: "Where our facts come from", s: "Sources and how we check", h: "/sources", i: "info" }, { g: "Pages", t: "Home", s: "THE VOTE", h: "/", i: "home" }, ];

export function siteIndex(): IndexEntry[] { const state = stateConfig(); const races = allRaces(state); const house = races.filter((race) => race.office === "house").length;
  const statePage: IndexEntry = { g: "Pages", t: state.name, s: [races.some((race) => race.office === "senate") ? "1 Senate race" : null, `${house} House ${house === 1 ? "race" : "races"}`].filter(Boolean).join(", "), h: statePath(state), i: "pin" };
  const raceRows: IndexEntry[] = races.map((race) => ({ g: "Races", t: race.title, s: `${state.name}, ${race.people.length} candidates`, h: `/races/${race.raceId}`, i: "ballot" }));
  const people: IndexEntry[] = races.flatMap((race) => race.people.map((person) => ({ g: "Candidates" as const, t: person.name, s: `${person.role}, ${race.title}`, h: `/candidates/${person.id}`, img: person.photo?.small ?? null }))); const committees: IndexEntry[] = races.flatMap((race) => race.people.flatMap((person) => {
      const committee = campaignCommittee(person); if (!committee) return []; return [ { g: "Committees" as const, t: committeeTitle(committee.name), s: `${person.name}’s campaign · FEC ${committee.committeeId}`, h: `/finance/committees/${committee.committeeId}`, i: "building" as const }, ]; }));
  return [PAGES[0], statePage, ...PAGES.slice(1), ...raceRows, ...people, ...committees]; }
function generalElectionDay(year: number): number { const weekday = new Date(Date.UTC(year, 10, 1)).getUTCDay(); const firstMonday = 1 + ((8 - weekday) % 7); return firstMonday + 1; }
export function generalElectionLabel(year: number): string { return `November ${generalElectionDay(year)}, ${year}`; }
function senateScoreSentence(count: number): string { if (count <= 0) return "No Senate filings"; if (count === 1) return "Someone has filed for Senate"; return `${count} Senate races have a filing`; }
export function candidatesSoFarLine(count: number): string { const people = Math.max(0, Math.trunc(count)); if (people === 1) return "1 candidate so far"; return `${people} candidates so far`; }
export function senateBoardLine(count: number): string { if (count <= 0) return "Senate — no filing yet for the statewide seat."; return `Senate — ${candidatesSoFarLine(count)}.`; }

export function officeOneLiner(race: Pick<Race, "office" | "district">): string | null { if (race.office === "senate") return "The U.S. Senate seat for the whole state.";
  if (race.office === "house") { const code = race.district?.trim() ?? ""; if (code === "00" || code === "0") return "The U.S. House seat for the whole state."; return "The U.S. House seat for this district."; } return null; }
export function jurisdictionRepeatsTitle(title: string, jurisdiction: string): boolean { const place = jurisdiction.trim().toLowerCase(); if (!place) return true; return title.toLowerCase().includes(place); }

function houseScoreSentence(withFilings: number, total: number): string { const filed = Math.max(0, withFilings); if (total > 0) { const verb = filed === 1 ? "has" : "have"; return `${filed} of ${total} districts ${verb} a filing`; } if (filed === 0) return "No House district has a filing"; if (filed === 1) return "1 district has a filing";
  return `${filed} districts have a filing`; }

function emptyDistrictSentence(district: string | null | undefined): string { const code = district?.trim() ?? ""; if (code === "00") return "No one has filed for the at-large seat yet.";
  if (/^\d+$/.test(code)) { const number = Number(code); if (number === 0) return "No one has filed for the at-large seat yet."; return `No one has filed in District ${number} yet.`; } return "No one has filed in this district yet."; }
function emptySenateSentence(): string { return "No one has filed for Senate yet."; }

export function runningForLine(race: Pick<Race, "office" | "title" | "jurisdiction" | "state" | "district">): string { if (race.office === "senate") { const place = placeName(race); return place ? `U.S. Senate — ${place}` : "U.S. Senate"; } if (race.office === "house") { const place = placeName(race); return place ? `U.S. House — ${place}` : "U.S. House"; }
  if (race.office === "president") return "President"; return race.title; }
export function emptyRaceSentence(race: Pick<Race, "office" | "district">): string { if (race.office === "house") return emptyDistrictSentence(race.district); if (race.office === "senate") return emptySenateSentence(); return "No one has filed yet."; }
type EmptyHouseCandidate = Pick<Race, "office" | "state" | "cycle" | "district" | "raceId" | "empty">;

export function emptyHouseNext(race: EmptyHouseCandidate, races: readonly EmptyHouseCandidate[]): { raceId: string; label: string } | null { if (race.office !== "house" || race.empty !== true || !race.state) return null; if (isBogusAtLargeContest(race)) return null;
  const same = races.filter((item) => item.raceId !== race.raceId && item.cycle === race.cycle && item.state === race.state && !isBogusAtLargeContest(item)); const senate = same.find((item) => item.office === "senate" && item.empty !== true); if (senate) return { raceId: senate.raceId, label: "See the Senate race" }; const origin = Number(race.district);
  const filed = same.filter((item) => item.office === "house" && item.empty !== true); if (filed.length === 0 || !Number.isFinite(origin)) return null;
  const nearest = [...filed].sort((a, b) => { const distance = Math.abs(Number(a.district) - origin) - Math.abs(Number(b.district) - origin); if (distance !== 0) return distance; return (a.district ?? "").localeCompare(b.district ?? ""); })[0]; return nearest ? { raceId: nearest.raceId, label: "See a nearby district" } : null; }
function placeName(race: Pick<Race, "office" | "jurisdiction" | "state" | "district">): string { const jurisdiction = race.jurisdiction.trim(); if (jurisdiction) return jurisdiction; if (!race.state) return ""; if (race.office === "house" && race.district) { return houseContestJurisdiction(race.state, race.district); } return stateName(race.state); }

export function spotlightRaces(races: readonly Race[]): Race[] { const stored = races.filter((race) => raceHasCandidates(race)); const picks: Race[] = []; const president = freshest(stored.filter((race) => race.office === "president")); const senate = freshest(stored.filter((race) => race.office === "senate"));
  const house = freshest(stored.filter((race) => race.office === "house")); if (president) picks.push(president); if (senate) picks.push(senate); if (house) picks.push(house); if (picks.length >= 3) return picks.slice(0, 3); const used = new Set(picks.map((race) => race.raceId)); const rest = stored.filter((race) => !used.has(race.raceId)).sort(byFreshest);
  for (const race of rest) { if (picks.length >= 3) break; picks.push(race); } return picks; }

export function stateRaces(races: readonly Race[], postal: string): Race[] { return races .filter((race) => race.state === postal && race.office !== "president" && !isBogusAtLargeContest(race)).sort((a, b) => { const byOffice = OFFICE_ORDER.indexOf(a.office) - OFFICE_ORDER.indexOf(b.office); if (byOffice !== 0) return byOffice;
      const byDistrict = (a.district ?? "").localeCompare(b.district ?? ""); if (byDistrict !== 0) return byDistrict; return a.raceId.localeCompare(b.raceId); }); }
export function presidentialRace(races: readonly Race[]): Race | null { const matches = races.filter((race) => race.office === "president"); if (matches.length === 0) return null; return [...matches].sort(byFreshest)[0] ?? null; }
type StateCoverage = { empty: boolean; lines: string[]; scopeNote: string; }; type StateScoreboard = { senateFilings: number; districtsWithFilings: number; districtsTotal: number; filingsSoFarOnly: true; };

export function senateCandidateCount(races: readonly Pick<Race, "office" | "raceId" | "empty">[], countFor: (raceId: string) => number | null | undefined): number | null { const senate = races.filter((race) => race.office === "senate"); if (senate.length === 0) return 0; let total = 0;
  for (const race of senate) { if (race.empty === true) continue; const count = countFor(race.raceId); if (count == null) return null; total += count; } return total; }

export function stateScoreboard(races: readonly Race[], postal: string, cycle?: number): StateScoreboard { const local = stateRaces(races, postal); const senateFilings = local.filter((race) => race.office === "senate" && raceHasCandidates(race)).length;
  const cycles = cycle != null ? [cycle] : [ ...new Set(races.flatMap((race) => (race.cycle != null && race.cycle > 0 ? [race.cycle] : []))), ]; const row = houseCoverageForRaces(races, cycles, postal).find((item) => item.state === postal);
  return { senateFilings, districtsWithFilings: row?.districtsWithFilings ?? 0, districtsTotal: row?.districtsTotal ?? 0, filingsSoFarOnly: true }; }

function stateCoverage(races: readonly Race[], postal: string, cycle?: number): StateCoverage { const board = stateScoreboard(races, postal, cycle); const lines: string[] = []; if (board.senateFilings > 0) lines.push(`${senateScoreSentence(board.senateFilings)}.`);
  if (board.districtsTotal > 0 || board.districtsWithFilings > 0) { lines.push(`${houseScoreSentence(board.districtsWithFilings, board.districtsTotal)}.`); } return { empty: board.senateFilings === 0 && board.districtsWithFilings === 0, lines, scopeNote: FORM2_SCOPE_NOTE }; }
export function filingCoverageLabel(races: readonly Race[], postal: string, cycle?: number): string { const coverage = stateCoverage(races, postal, cycle); if (coverage.lines.length === 0) return `No filings yet. ${coverage.scopeNote}`; return `${coverage.lines.join(" ")} ${coverage.scopeNote}`; }
export function statesWithRaces(races: readonly Race[]): string[] { return [ ...new Set(races .filter((race) => raceHasCandidates(race)).map((race) => race.state).filter((state): state is string => state != null && state.length > 0)), ].sort(); }
function freshest(races: readonly Race[]): Race | null { if (races.length === 0) return null; return [...races].sort(byFreshest)[0] ?? null; }
function byFreshest(a: Race, b: Race): number { const byTime = (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""); if (byTime !== 0) return byTime; return a.raceId.localeCompare(b.raceId); }
