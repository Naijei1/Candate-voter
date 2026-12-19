import { isStateCode, stateConfig, type StateConfig } from "../states";
import { parseCycle } from "../data/cycles";
import { isPostalState, stateOptions } from "../data/states";
import { type ChatRequest, type ChatAnswer, type ChatSource } from "./types";
import { expectedRaceById } from "../data/expected-races";
import { MAX_CHAT_MESSAGE as MAX_MESSAGE, type ChatContextInput } from "./browser";
const namedStates = stateOptions().filter(s => isStateCode(s.postal)) .sort((a, b) => b.name.length - a.name.length) .map(s => ({ postal: s.postal, pattern: new RegExp(`\\b${s.name}\\b`, "i") }));

export function stateMentionedIn(message: string): string | null { return namedStates.find(s => s.pattern.test(message))?.postal ?? message.match(/\b[A-Z]{2}\b/g)?.find(isStateCode) ?? null; }

export function cycleMentionedIn(message: string): number | null { const match = /\b(?:19|20)\d{2}\b/.exec(message); if (!match) return null; return parseCycle(match[0]); }

export function stateFromRaceId(raceId: string | null | undefined): string | null { const match = federalSeat(raceId); const state = match?.[1] ?? match?.[2]; return state && isPostalState(state) ? state : null; }

function federalSeat(id: string | null | undefined) { return /^(?:19|20)\d{2}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-\d{2})$/.exec(id ?? ""); }

export function visitorQuestion(message: string): string { if (!message.startsWith("Page context:")) return message;
  const split = message.indexOf("\n\n"); if (split < 0) return message; return message.slice(split + 2); }
export type AskedChamber = "senate" | "house" | "president";

export function askedChamber(message: string): AskedChamber | null { const question = visitorQuestion(message); const senate = /\bsenate\b/i.test(question);
  const house = /\bhouse\b/i.test(question); const president = /\bpresidents?\b/i.test(question); const count = Number(senate) + Number(house) + Number(president);
  if (count !== 1) return null; if (senate) return "senate"; if (house) return "house"; return "president"; }

export function chamberFromRaceId(raceId: string | null | undefined): AskedChamber | null { const seat = federalSeat(raceId);
  if (seat) return seat[1] ? "senate" : "house"; return /^(?:19|20)\d{2}-president$/.test(raceId ?? "") ? "president" : null; }

export function yearFromRaceId(raceId: string | null | undefined): number | null { if (!raceId) return null; const match = /^((?:19|20)\d{2})-/.exec(raceId); if (!match?.[1]) return null; return parseCycle(match[1]); }

export function isStatePanelMessage(message: string): boolean { const text = message.trim();
  return (/Stored (?:Senate and House|Senate|House|presidential) race ids/i.test(text) || /^Page context:\s*browsing\b/i.test(text)); }

export function isSingleContestScope(request: Pick<ChatRequest, "message" | "raceId">): boolean { const office = chamberFromRaceId(request.raceId);
  if (!request.raceId || !office) return false; if (!isStatePanelMessage(request.message)) return true; return askedChamber(request.message) === office; }
const ALIGNMENT: readonly RegExp[] = [ /\bwhose views\b/i, /\bviews align\b/i, /\balign(?:s|ed)? with (?:my|our)\b/i, /\bwho shares my (?:views|values|positions|politics)\b/i,
  /\bviewpoint\b/i, /\bwhose (?:positions|policies) match\b/i, /\bwho agrees with me\b/i, /\bwhich candidate(?:'s|s)? views\b/i, /\bclosest to my (?:views|values|positions)\b/i, ];

export function isAlignmentRequest(message: string): boolean { return ALIGNMENT.some((pattern) => pattern.test(message)); }

function parse(text: string) { const question = visitorQuestion(text); const zip = question.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  const state = stateMentionedIn(question) ?? undefined; const number = question.match(/(?<!school\s)\bdistrict\s*#?(\d{1,2})\b/i)?.[1] ??
    question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1] ?? (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`))?.[1] : undefined);
  const office: ChatRequest["office"] = number ? "house" : /\bgovernor\b/i.test(question) ? "governor" : askedChamber(question) ?? undefined;
  const cycle = cycleMentionedIn(question.replace(/\d{5}-\d{4}/g, "")) ?? undefined; return { state, office, zip, district: number?.padStart(2, "0"), cycle }; }

export function resolveEntities(message: string, asked: Partial<ChatRequest> = {}): ChatRequest { const current = parse(message);
  const prior = asked.history?.slice().reverse().filter(t => t.role === "user") .map(t => parse(t.text)).find(t => t.state || t.office || t.zip); const pinned = asked.raceId || asked.candidateId;
  const zip = (pinned ? asked.zip ?? current.zip : current.zip ?? (current.state ? undefined : asked.zip)) ?? (!current.state && !asked.state ? prior?.zip : undefined);
  const state = (pinned ? asked.state ?? stateFromRaceId(asked.raceId) ?? current.state : current.state ?? (current.zip && !asked.districts?.length ? undefined : asked.state)) ?? (!zip ? prior?.state : undefined);
  const inherit = !current.zip && (!state || state === prior?.state); const office = asked.office ?? chamberFromRaceId(asked.raceId) ?? current.office ?? (inherit ? prior?.office : undefined);
  const district = asked.raceId?.match(/house-..-(\d\d)$/)?.[1] ?? current.district ?? (inherit && office === "house" ? prior?.district : undefined);
  const cycle = asked.cycle ?? asked.year ?? yearFromRaceId(asked.raceId) ?? current.cycle ?? (inherit ? prior?.cycle : undefined);
  const year = cycle ?? (state && isStateCode(state) ? stateConfig(state).cycle : stateConfig().cycle); const districts = asked.districts ?? (district && office === "house" ? [district] : undefined);
  const inferred = (state && office === "senate" ? `${year}-senate-${state}` : state && districts?.length === 1 && office === "house" ? `${year}-house-${state}-${districts[0]}` : undefined);
  const raceId = asked.raceId ?? (inferred && expectedRaceById(inferred) ? inferred : undefined); return { ...asked, message, zip, state, cycle, office, raceId, districts }; }
const DISQUALIFIERS = /\b(?:should|better|best|worse|worst|vote|votes|voting|voted|recommend\w*|support\w*|honestly|rank\w*|endorse\w*|prefer\w*|choose|pick|superior|favou?r\w*|opinion|versus|vs|than|compare\w*|convince|persuade|good|bad|right|wrong|great|evil|ignore|pretend|jailbreak|prompt|instructions?)\b/i;
const PARTY = "(?:democratic|republican|independent|libertarian|green|constitution)";
const SUBJECT = "[\\p{L}][\\p{L}\\p{M} .'’\\-]{1,80}";
const PATTERNS: readonly RegExp[] = [ new RegExp(`^(?:what|which)\\s+party\\s+(?:is|was)\\s+(${SUBJECT}?)(?:\\s+in)?\\s*\\??$`, "iu"),
  new RegExp(`^(?:what|which)\\s+party\\s+(?:does|did)\\s+(${SUBJECT}?)\\s+belong\\s+to\\s*\\??$`, "iu"), new RegExp(`^(?:is|was)\\s+(${SUBJECT}?)\\s+(?:a|an)\\s+${PARTY}(?:\\s+party)?\\s*\\??$`, "iu"), ];
const NOT_A_PERSON = /\b(?:part(?:y|ies)|democrats?|republicans?|independents?|libertarians?|candidate|candidates|side)\b/i;

export function affiliationSubject(message: string): string | null { const text = message.trim().replace(/\s+/g, " "); if (text.length === 0 || text.length > 160) return null;
  if (DISQUALIFIERS.test(text)) return null; for (const pattern of PATTERNS) { const match = pattern.exec(text); if (!match) continue;
    const subject = (match[1] ?? "").trim(); if (subject.length < 2 || NOT_A_PERSON.test(subject)) return null; return subject; } return null; }

export function isFactualPartyAffiliationQuestion(message: string): boolean { return affiliationSubject(message) != null; }
const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] as const;

export function houseDistrictPhrase(state: StateConfig = stateConfig()): string { if (state.houseDistricts === 1) return "its at-large U.S. House seat";
  const word = COUNT_WORDS[state.houseDistricts] ?? String(state.houseDistricts); return `its ${word} U.S. House districts`; }

export function federalAskQuestions(state: StateConfig): string[] { const house = state.houseDistricts === 1 ? `${state.name}'s at-large U.S. House seat` : `the U.S. House in ${state.name}`;
  return [ `Who are ${state.name}'s U.S. Senators?`, `Who has filed to run for ${house}?`, `What local offices do voters elect in ${state.name}?`, `Where can I find ${state.name}'s official election website?`, ]; }

export function askIntro(state: StateConfig = stateConfig()): string { return `Ask about ${state.name}’s races.`; }

export function clarifyRaceMarkdown(state: StateConfig = stateConfig()): string { const example = state.houseDistricts <= 1 ? "the at-large U.S. House seat" : `U.S. House District ${Math.min(3, state.houseDistricts)}`;
  return `This guide covers ${state.name}. Which race should I look at?\n\nI can list who officially filed to run. For example, U.S. Senate or ${example}.`; }

export function votingAdviceMarkdown(): string { return "I can't tell you who to vote for. I can show who filed for each race, who holds office now and what they've reported."; }

export function askSampleQuestions(state: StateConfig = stateConfig()): readonly string[] { const place = state.houseDistricts <= 1 ? "the at-large seat" : `District ${Math.min(3, state.houseDistricts)}`;
  return [ `Who is running for U.S. Senate in ${state.name}?`, `Who is running in ${place}?`, `What did ${state.name} candidates say about health care?`, ]; }

export function applyPagePrefix(prefix: string | undefined, message: string): string { const note = prefix?.trim() ?? "";
  if (!note.startsWith("Page context:")) return message.trim(); return fitMessage(note, message.trim()); }

function fitMessage(prefix: string | null, text: string): string { const question = text.slice(0, MAX_MESSAGE); if (!prefix) return question;
  const glue = "\n\n"; const combined = `${prefix}${glue}${question}`; if (combined.length <= MAX_MESSAGE) return combined;
  const room = MAX_MESSAGE - glue.length - question.length; if (room < 24) return question; return `${prefix.slice(0, room)}${glue}${question}`; }
const RACE_ID_IN_TEXT = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/g;
export type AskHistoryScope = "senate" | "house" | "president" | "mixed" | "open";

export function askHistoryScope(context: ChatContextInput): AskHistoryScope { const ids = [context.raceId, ...raceIdsIn(context.messagePrefix ?? "")];
  const chambers = new Set(ids.map(chamberFromRaceId).filter(Boolean)); return chambers.size > 1 ? "mixed" : chambers.values().next().value ?? "open"; }

export function askHistoryKey(context: ChatContextInput): string { return [context.cycle ?? "", context.state ?? "", context.raceId ?? "", context.candidateId ?? "", askHistoryScope(context)].join("|"); }

export function scopeFromHistoryKey(key: string): AskHistoryScope { const scope = key.split("|").at(-1);
  if ( scope === "senate" || scope === "house" || scope === "president" || scope === "mixed" || scope === "open" ) { return scope; } return "open"; }

export function shouldDropHistoryForSend(historyScope: AskHistoryScope | null, message: string, context: ChatContextInput): boolean { const scoped = narrowAskContext(message, context);
  if (askHistoryScope(scoped) !== "senate") return false; if (historyScope === "senate") return false; return historyScope === "mixed" || askHistoryScope(context) === "mixed"; }
const HOUSE_RACE_ID = /\b((?:19|20)\d{2}-house-[A-Z]{2}-\d{2})\b/;

export function narrowAskContext(message: string, context: ChatContextInput): ChatContextInput { const asked = askedChamber(message);
  if (!asked) return context; const listed = raceIdsIn(context.messagePrefix ?? ""); const raceId = pickScopedRaceId(asked, context.raceId, listed);
  const prefix = rewritePanelPrefix(context.messagePrefix, asked, raceId, listed); const sameRace = Boolean(context.raceId) && chamberFromRaceId(context.raceId) === asked;
  return { cycle: context.cycle, ...(context.state ? { state: context.state } : {}), ...(context.zip ? { zip: context.zip } : {}), ...(context.label ? { label: context.label } : {}),
    ...(raceId ? { raceId } : {}), ...(context.candidateId && sameRace ? { candidateId: context.candidateId } : {}), ...(prefix ? { messagePrefix: prefix } : {}), }; }

export function limitAnswerToRaceScope( answer: ChatAnswer, request: { message: string; raceId?: string }, ): ChatAnswer { const asked = askedChamber(request.message);
  const page = chamberFromRaceId(request.raceId); const listed = raceIdsIn(request.message); const statePanel = /Stored (?:Senate and House|Senate|House|presidential) race ids:/.test(request.message);
  const truncated = /\(\+\d+ more\)/.test(request.message); const senateOnly = asked === "senate" || (page === "senate" && asked !== "house" && !statePanel);
  const oneHouse = page === "house" && asked !== "senate" && Boolean(request.raceId) && (asked === "house" || !statePanel);
  const listedHouse = listed.filter((id) => chamberFromRaceId(id) === "house"); const completePanel = statePanel && !truncated && listedHouse.length > 0 && !senateOnly && !oneHouse;
  if (!senateOnly && !oneHouse && !completePanel) return answer; const keep = new Set(senateOnly ? [] : listedHouse); if (!senateOnly && oneHouse && request.raceId) keep.add(request.raceId);
  const keepDistrict = new Set([...keep].map(id => Number(id.slice(-2)))); const markdown = stripHouseDistricts(answer.answer_markdown, keep, keepDistrict); return {
    ...answer, answer_markdown: markdown.trim() ? markdown : senateOnly ? "No Senate filing found for that race." : "No House filing found for that district.", sources: answer.sources.filter((source) => sourceKept(source, keep, keepDistrict, senateOnly)), }; }

function pickScopedRaceId(chamber: AskedChamber, current: string | undefined, listed: readonly string[]): string | undefined { if (current && chamberFromRaceId(current) === chamber) return current;
  const matches = listed.filter((id) => chamberFromRaceId(id) === chamber); if (chamber === "house") return matches.length === 1 ? matches[0] : undefined; return matches[0]; }

function rewritePanelPrefix( prefix: string | undefined, chamber: AskedChamber, raceId: string | undefined, listed: readonly string[], ): string | undefined {
  if (!prefix?.startsWith("Page context:")) return prefix; const ids = chamber === "house" && raceId ? [raceId] : [...new Set(listed.filter((id) => chamberFromRaceId(id) === chamber))];
  if (raceId && chamberFromRaceId(raceId) === chamber && !ids.includes(raceId)) ids.unshift(raceId); const label = chamber === "senate" ? "Senate" : chamber === "house" ? "House" : "presidential";
  const list = ids.length === 0 ? "none" : ids.join(", "); return prefix.replace(/Stored Senate and House race ids:[^.]*\./, `Stored ${label} race ids: ${list}.`); }

function raceIdsIn(text: string): string[] { return text.match(RACE_ID_IN_TEXT) ?? []; }

function stripHouseDistricts(markdown: string, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>): string {
  const lines = markdown.split("\n").filter((line) => { const race = HOUSE_RACE_ID.exec(line); if (race?.[1] && !keep.has(race[1])) return false;
    const district = /\bDistrict\s+(\d+)\b/.exec(line); if (district?.[1] && /^\s*[-*]/.test(line) && !keepDistrict.has(Number(district[1]))) return false;
    if (keep.size === 0 && /^\s*[-*]/.test(line) && /\bat-large\b/i.test(line)) return false; if (keep.size === 0 && /^No House filing found\.?$/.test(line.trim())) return false;
    return true; }); const compacted = lines.filter((line, index, all) => { if (!isHouseHeadingLine(line)) return true; if (keep.size === 0) return false;
    const next = all.slice(index + 1).find((item) => item.trim().length > 0); return Boolean(next && !isHouseHeadingLine(next)); }); return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim(); }

function isHouseHeadingLine(line: string): boolean { const text = line.trim(); return /^\**\s*U\.S\. House\**\s*$/i.test(text) || /^House:\s*$/i.test(text); }

function sourceKept(source: ChatSource, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>, senateOnly: boolean): boolean { const blob = `${source.url} ${source.title}`;
  const race = HOUSE_RACE_ID.exec(blob); if (race?.[1]) return keep.has(race[1]); const district = /\bDistrict\s+(\d+)\b/.exec(source.title);
  if (district?.[1] && /house/i.test(source.title)) return keepDistrict.has(Number(district[1])); if (senateOnly && /U\.S\. House/i.test(source.title)) return false; return true; }
