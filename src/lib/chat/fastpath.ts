import { allMembers, memberForRace, CONGRESS_SOURCE } from "../congress/officeholders";
import { normalizePersonName } from "../data/names";
import { loadPublicCandidates, type PublicCandidate } from "../data/view";
import { KY_FEDERAL_RACES, primaryResults } from "../site/certified-results";
import { kyBallot, kyBallotIds, KY_BALLOT_CHECKED, KY_BALLOT_SOURCES } from "../site/ky-ballot";
import { type ToolContext } from "./tools";
import { candidatesWithEvidence, compareBasis, comparisonOnTopic, normalizeTopic, REFUSALS, selectCandidates, type Claim, type Evidence } from "../compare/evidence";
import { type CompareService } from "../compare/service";
import { recordsOnlySummary } from "../compare/summarize";
import { mentionedCandidates, mentionedRaces } from "../site/ky-candidate-mentions";
import { cycleMentionedIn, isStatePanelMessage, stateFromRaceId, stateMentionedIn, visitorQuestion, yearFromRaceId, isAlignmentRequest, affiliationSubject } from "./scope";
import { citationLink } from "./browser";
import { type ChatAnswer, type ChatRequest, type ChatSource } from "./types";
import { expectedRaceById } from "../data/expected-races";
import { isStateCode, stateConfig } from "../states";
type Status = "nominee" | "write_in" | "lost_primary" | "withdrew" | "filed";

export function aliases(name: string) { const key = name.toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();
  const parts = key.split(" "); const names = new Set([key]); if (parts.length > 2) names.add(parts[0] + " " + parts.at(-1));
  const nickname = name.match(/["“]([^"”]+)["”]/)?.[1]; if (nickname) names.add(nickname.toLowerCase() + " " + parts.at(-1));
  if (names.has("andy barr") || key === "garland hale barr") { names.add("garland hale barr"); names.add("andy barr"); } return names; }

function nameIndex<T extends { name: string }>(people: readonly T[]) { const index = new Map<string, T[]>();
  for (const person of people) { for (const name of aliases(person.name)) {
      const entries = index.get(name) ?? []; entries.push(person); index.set(name, entries); } }
  return (subject: string) => [...new Set([...aliases(subject)].flatMap(name => index.get(name) ?? []))]; }
const membersNamed = nameIndex(allMembers());
const candidatesNamed = nameIndex(KY_FEDERAL_RACES.flatMap(id => kyBallot(id)?.people ?? []));

export function indexedPerson(subject: string, now: Date) {
  const members = membersNamed(subject).filter(m => Date.parse(m.termStart + "T17:00Z") <= +now && +now < Date.parse(m.termEnd + "T17:00Z"));
  if (members.length) return members.length === 1 ? members[0] : undefined;
  const people = candidatesNamed(subject); return people.length === 1 ? people[0] : undefined; }

export async function buildRoster(raceId: string, ctx: ToolContext, loaded?: PublicCandidate[]) {
  const ballot = kyBallot(raceId); const incumbents = memberForRace(raceId, ctx.now);
  const ids = ballot && kyBallotIds(ballot); const nominees = ballot?.people.map(p => ({
    displayName: p.name, candidateId: p.id, partyLabel: p.party, status: p.role === "nominee" ? "nominee" as const : "write_in" as const, })) ?? [];
  const names = new Set(nominees.flatMap(p => [...aliases(p.displayName)]));
  const losses = nameIndex(primaryResults(raceId).flatMap(r => r.candidates.filter(c => !c.winner)));
  function filingStatus(person: PublicCandidate): Status { if ("status" in person && person.status === "withdrew") return "withdrew";
    if (losses(person.displayName).length) return "lost_primary"; return person.writeIn ? "write_in" : "filed"; }
  const filings = (loaded ?? await loadPublicCandidates(ctx.repo, raceId))
    .filter(p => !ids?.has(p.fecCandidateId ?? p.candidateId) && ![...aliases(p.displayName)].some(n => names.has(n)))
    .map(p => ({ ...p, displayName: normalizePersonName(p.displayName) ?? p.displayName, status: filingStatus(p) }));
  const candidates = ballot ? nominees : filings;
  const coverage = ballot ? "complete" : filings.length ? "fec_only" : incumbents.length ? "officeholder_only" : "none";
  return { candidates, otherFilings: ballot ? filings : [], incumbents, coverage }; }

function requestedTopic(question: string): string | undefined {
  const phrase = /^(?:on|about|regarding)\s+([^,?!]+),/i.exec(question)?.[1] ?? /\b(?:on|about|regarding|when it comes to)\s+([^,?!]+)/i.exec(question)?.[1] ??
    /(?:['’]s|\btheir)\s+([^,?!]+?)\s+(?:polic(?:y|ies)|positions?|stances?)\b/i.exec(question)?.[1]; if (!phrase) return;
  const topic = normalizeTopic(phrase .replace(/^their\s+/i, "") .replace(/(?:^|\s)and (?:where|how|what)\b.*$/i, "")
    .replace(/\s+(?:in this race|differ|compare)\s*\.?$/i, "") .replace(/\s+(?:polic(?:y|ies)|positions?|stances?)\s*\.?$/i, ""));
  if (!topic || /^(?:(?:\w+ )?ballot|(?:general |policy )?issues|policy|positions|records|stances)$/.test(topic)) return; return topic; }

export async function comparisonAnswer( request: ChatRequest, clientKey: string, service?: CompareService,
): Promise<{ answer: ChatAnswer; headers?: Record<string, string>; status?: number } | null> { const question = visitorQuestion(request.message);
  if (!/\b(?:compar(?:e|ed|ing|ison)|differ(?:s|ed|ences?|ent)?|agree(?:s|d|ment)?|common ground|in common|similarities|versus|vs\.?)\b/i.test(question)) return null;
  const state = stateMentionedIn(question) ?? request.state ?? stateFromRaceId(request.raceId);
  const cycle = request.cycle ?? cycleMentionedIn(question) ?? yearFromRaceId(request.raceId);
  const topic = requestedTopic(question); const suffix = topic ? " on " + topic.slice(0, 80) : "";
  const clarification: ChatAnswer = { outcome: "needs_clarification", refused: false, sources: [],
    answer_markdown: "Which race should I compare? Issue records are available for Kentucky’s 2026 federal races.",
    suggestions: ["Compare Kentucky Senate candidates" + suffix, "Compare Kentucky district 6 candidates" + suffix], };
  if ((state && state !== "KY") || (cycle && cycle !== 2026)) {
    if (!request.raceId) return /\b(candidates|them)\b/i.test(question) ? { answer: clarification } : null;
    if (!topic && !/\b(candidates|positions|issues|them)\b/i.test(question)) return null;
    return { answer: { outcome: "coverage_gap", refused: false, sources: [],
        answer_markdown: `Issue comparisons are missing for this race. [View race records](/races/${request.raceId})`, }, }; }
  const people = mentionedCandidates(question, true);
  if (!people.length && /\bhouse\b/i.test(question) && /\bsenate\b/i.test(question) && !/\bdistrict\b/i.test(question)) return null;
  const reportRaces = people.length ? [] : mentionedRaces(question, true);
  const raceIds = [...new Set([...people.map((person) => person.raceId), ...reportRaces])];
  if (!raceIds.length && request.raceId && !isStatePanelMessage(request.message) &&
      /\b(?:they|them|their|candidates?|this race)\b/i.test(question) && compareBasis(request.raceId)) raceIds.push(request.raceId);
  if (!raceIds.length) return /\b(candidates|them)\b/i.test(question) ? { answer: clarification } : null;
  const sources = new Map<string, ChatSource>(); function add(row: Evidence) {
    if (!sources.has(row.sourceUrl)) sources.set(row.sourceUrl, { title: row.sourceName, url: row.sourceUrl, as_of: row.sourceDate ?? "unknown" }); }
  function sourceLink(row: Evidence) { add(row); const label = row.sourceName.replace(/[\[\]]/g, "");
    return citationLink(row.sourceUrl) ? ` [${label}](${row.sourceUrl})` : ""; }
  function records(evidence: readonly Evidence[]) { const listed = new Set<string>();
    return evidence.flatMap((row) => { if (!row.personId || listed.has(row.personId)) return []; listed.add(row.personId);
      return [`- ${row.personName} · ${row.kind === "vote" ? "Official record" : "Candidate says"} · ${row.text}${sourceLink(row)}`]; }); }
  function answer(lines: string[]): ChatAnswer { return { answer_markdown: lines.join("\n\n"), sources: [...sources.values()], refused: false }; }
  if (raceIds.length > 1) { const bases = raceIds.flatMap((id) => { const basis = compareBasis(id);
      if (!basis) return []; const names = people.filter((person) => person.raceId === id);
      return [{ basis: selectCandidates(basis, names.map((person) => person.id)), names }]; });
    const focused = topic ? bases.map((entry) => ({ ...entry, basis: comparisonOnTopic(entry.basis, topic) })) : null;
    const lines = (focused ?? bases).flatMap(({ basis, names }) => { const list = records(basis.evidence);
      const ballot = basis.evidence.find((row) => !row.personId); if (ballot) add(ballot);
      return [`## ${basis.title}`, ...(names.length ? [names.map((person) => person.name).join(", ")] : []),
        ...(list.length ? [list.join("\n")] : ["No matching records for this issue."]), `[Compare this race](/races/${basis.raceId}/compare)`]; });
    return { answer: answer(["Here are the candidate records for each race.", ...lines]) }; }
  const [raceId] = raceIds; const basis = compareBasis(raceId); if (!basis) return null;
  const personIds = people.length > 1 ? people.map((person) => person.id) : undefined;
  const selected = selectCandidates(basis, personIds); const focused = topic ? comparisonOnTopic(selected, topic) : null;
  if (focused && candidatesWithEvidence(focused) < 2) {
    const missing = selected.people.filter(p => !focused.evidence.some(row => row.personId === p.id));
    const lines = [ `## ${basis.title}`, ...records(focused.evidence), ...missing.map(p => `${p.name} — no matching record on ${topic}.`),
      `[Compare this race](/races/${raceId}/compare)` ]; return { answer: { ...answer(lines), outcome: "coverage_gap" } }; }
  const result = await service?.handle(raceId, clientKey, personIds, topic);
  const summary = result?.body ?? recordsOnlySummary(focused ?? selected, null);
  const byId = new Map([...basis.evidence.filter((row) => !row.personId), ...summary.evidence].map((row) => [row.id, row]));
  function claims(rows: readonly Claim[]) { return rows.map((claim) => {
      const links = new Set(claim.cites.flatMap((cite) => { const row = byId.get(cite);
        return row ? [sourceLink(row)] : []; })); return `- ${claim.text}${[...links].join("")}`; }).join("\n"); }
  const lines = [summary.notice === REFUSALS.topic && (summary.differ.length || summary.agree.length) ? "" : summary.notice ?? "", "## What to know", claims(summary.know)];
  if (summary.mode === "ai" && (summary.differ.length || summary.agree.length)) lines.push("AI summary");
  const differ = claims(summary.differ) || summary.differRefusal; const agree = claims(summary.agree) || summary.agreeRefusal;
  if (differ) lines.push(`## Where they differ\n${differ}`); if (agree) lines.push(`## Where they agree\n${agree}`);
  if (!summary.differ.length && !summary.agree.length) { const list = records(summary.evidence);
    if (list.length) lines.push("## Candidate records", list.join("\n")); lines.push(`[Compare this race](/races/${raceId}/compare)`); }
  return { answer: answer(lines.filter(Boolean)), headers: result?.headers, status: result?.status === 429 ? 429 : 200 }; }
const ballotSource = KY_BALLOT_SOURCES[0];
const rosterQuestion = /\b(?:running|on (?:my|the|our) ballot|who are the candidates|who ran|who was on the ballot)\b/i;
const otherIntent = /\b(?:compare|primary|won|results|polls|why|policy|positions?|support|versus|against|how many|state senate|state house|mayor|council|school board|judge|sheriff|county|city|amendment|measure|referendum|ballot question)\b/i;

function raceIds(q: ChatRequest, year: number) { if (q.raceId) return [q.raceId];
  if (!q.zip || !q.districts || (q.office && q.office !== "house")) return [];
  const house = q.districts.map(d => `${year}-house-${q.state}-${d}`);
  return q.office === "house" ? house : [`${year}-senate-${q.state}`, ...house]; }

function fecSearch(id: string) { const [year, office, state, district] = id.split("-");
  const query = new URLSearchParams({ election_year: year, office: office === "house" ? "H" : "S", state });
  if (district) query.set("district", district); return "https://www.fec.gov/data/candidates/?" + query; }

export async function fastAnswer(q: ChatRequest, ctx: ToolContext): Promise<ChatAnswer | null> {
  const question = visitorQuestion(q.message); if (isAlignmentRequest(question)) return null;
  const sources: ChatSource[] = []; function link(title: string, url: string, as_of = "unknown") {
    if (!sources.some(s => s.url === url)) sources.push({ title, url, as_of }); return `[${title}](${url})`; }
  function answer(text: string, outcome: ChatAnswer["outcome"] = "answered"): ChatAnswer {
    sources.sort((a, b) => Number(b.url.startsWith("/")) - Number(a.url.startsWith("/")));
    return { answer_markdown: text, sources, refused: false, outcome }; }
  const subject = affiliationSubject(question); if (subject && !/\b(?:was|did)\b/i.test(question)) {
    const person = indexedPerson(subject, ctx.now); if (!person || person.party === "Write-in") return null;
    const page = "state" in person ? link(person.name, "/states/" + person.state.toLowerCase()) : link(person.name, "/candidates/" + person.id);
    const source = "state" in person ? link("Congressional records", person.url ?? CONGRESS_SOURCE.href, CONGRESS_SOURCE.retrievedAt)
      : link(ballotSource.name, ballotSource.url, KY_BALLOT_CHECKED); return answer(`${page} — ${person.party}. ${source}`); }
  if (otherIntent.test(question)) return null; const incumbent = /\b(?:incumbent|represents|holds this seat)\b/i.test(question);
  const roster = rosterQuestion.test(question); if (q.zip && !q.districts?.length && !q.raceId && (roster || incumbent)) {
    return answer("I couldn’t match this ZIP to a district. Check the ZIP or [browse state records](/states).", "no_match"); }
  if (!q.state || !isStateCode(q.state)) return null; const state = stateConfig(q.state); const ballot = q.raceId && kyBallot(q.raceId);
  if (ballot && /\braised?\b/i.test(question) && /\b(most|each|all)\b/i.test(question)) {
    const rows = ballot.people.flatMap(p => p.finance ? [{ name: p.name, ...p.finance }] : []) .sort((a, b) => b.receipts - a.receipts);
    if (!rows.length) return null; const header = link("Federal Election Commission receipts", "/races/" + ballot.raceId);
    const amounts = rows.map(r => { const total = r.receipts.toLocaleString("en-US", { style: "currency", currency: "USD" });
      return `- ${r.name} — ${total} through ${r.coverageEnd}. ${link(r.sourceLabel, r.sourceUrl, r.coverageEnd)}`; });
    return answer(`${header}, highest first. Committee reports and candidate totals cover different accounts.\n\n${amounts.join("\n")}`); }
  if (!incumbent && !roster) return null; const year = q.cycle ?? state.cycle;
  const races = raceIds(q, year).filter(id => expectedRaceById(id)); if (!races.length) return null;
  const lines = [link(state.name + " elections", "/states/" + state.slug)];
  if (q.zip && q.districts?.length) { lines.push(link("ZIP " + q.zip, "https://tigerweb.geo.census.gov/"));
    if (q.districts.length > 1) { lines.push("This ZIP spans several districts. Enter your street address in the " +
        link("official voter lookup", state.voterInfo.href) + " to check yours."); } }
  let gap = false; for (const id of races) { const [, office, code, district] = id.split("-");
    const title = office === "house" ? `U.S. House ${code}-${district}` : "U.S. Senate";
    lines.push("## " + link(year + " " + title, "/races/" + id));
    const records = await buildRoster(id, ctx, kyBallot(id) || incumbent ? [] : undefined);
    if (incumbent || !records.candidates.length) { for (const p of records.incumbents) {
        const member = link(p.name, p.url ?? CONGRESS_SOURCE.href, CONGRESS_SOURCE.retrievedAt);
        lines.push(`Current officeholder — ${member} (${p.party}).`); }
      if (incumbent && records.incumbents.length) continue; gap = true;
      lines.push(incumbent ? "The current officeholder record is missing." : "Candidate records are missing here. Filings may exist."); }
    if (records.coverage === "complete") { lines.push(link("General election ballot", ballotSource.url, KY_BALLOT_CHECKED)); } else {
      lines.push(link("Federal Election Commission (FEC) Form 2 filings", fecSearch(id)) + " do not confirm ballot status."); }
    lines.push(records.candidates.map(p => { const name = link(p.displayName, "/candidates/" + p.candidateId);
      if (p.status === "write_in") return `- ${name} — write-in`;
      const party = p.partyLabel.replace(/^(Republican|Democratic|Libertarian) Party$/, "$1");
      return `- ${name} — ${party} ${p.status.replace("_", " ")}`; }).join("\n")); }
  return answer(lines.join("\n\n"), gap ? "coverage_gap" : "answered"); }
