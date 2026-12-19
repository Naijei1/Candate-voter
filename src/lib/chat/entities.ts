import { isStateCode, stateConfig } from "../states";
import { parseCycle } from "../data/cycles";
import { isPostalState, stateOptions } from "../data/states";
import type { ChatRequest } from "./types";
import { expectedRaceById } from "../data/expected-races";

const namedStates = stateOptions().filter(s => isStateCode(s.postal)) .sort((a, b) => b.name.length - a.name.length)
  .map(s => ({ postal: s.postal, pattern: new RegExp(`\\b${s.name}\\b`, "i") }));

export function stateMentionedIn(message: string): string | null {
  return namedStates.find(s => s.pattern.test(message))?.postal ?? message.match(/\b[A-Z]{2}\b/g)?.find(isStateCode) ?? null;
}

export function cycleMentionedIn(message: string): number | null {
  const match = /\b(?:19|20)\d{2}\b/.exec(message);
  if (!match) return null;
  return parseCycle(match[0]);
}

export function stateFromRaceId(raceId: string | null | undefined): string | null {
  const match = federalSeat(raceId);
  const state = match?.[1] ?? match?.[2];
  return state && isPostalState(state) ? state : null;
}

function federalSeat(id: string | null | undefined) { return /^(?:19|20)\d{2}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-\d{2})$/.exec(id ?? ""); }

export function visitorQuestion(message: string): string {
  if (!message.startsWith("Page context:")) return message;
  const split = message.indexOf("\n\n");
  if (split < 0) return message;
  return message.slice(split + 2);
}

export type AskedChamber = "senate" | "house" | "president";

export function askedChamber(message: string): AskedChamber | null {
  const question = visitorQuestion(message);
  const senate = /\bsenate\b/i.test(question);
  const house = /\bhouse\b/i.test(question);
  const president = /\bpresidents?\b/i.test(question);
  const count = Number(senate) + Number(house) + Number(president);
  if (count !== 1) return null;
  if (senate) return "senate";
  if (house) return "house";
  return "president";
}

export function chamberFromRaceId(raceId: string | null | undefined): AskedChamber | null {
  const seat = federalSeat(raceId);
  if (seat) return seat[1] ? "senate" : "house";
  return /^(?:19|20)\d{2}-president$/.test(raceId ?? "") ? "president" : null;
}

export function yearFromRaceId(raceId: string | null | undefined): number | null {
  if (!raceId) return null;
  const match = /^((?:19|20)\d{2})-/.exec(raceId);
  if (!match?.[1]) return null;
  return parseCycle(match[1]);
}

export function isStatePanelMessage(message: string): boolean {
  const text = message.trim();
  return (/Stored (?:Senate and House|Senate|House|presidential) race ids/i.test(text) || /^Page context:\s*browsing\b/i.test(text));
}

export function isSingleContestScope(request: Pick<ChatRequest, "message" | "raceId">): boolean {
  const office = chamberFromRaceId(request.raceId);
  if (!request.raceId || !office) return false;
  if (!isStatePanelMessage(request.message)) return true;
  return askedChamber(request.message) === office;
}

const ALIGNMENT: readonly RegExp[] = [
  /\bwhose views\b/i,
  /\bviews align\b/i,
  /\balign(?:s|ed)? with (?:my|our)\b/i,
  /\bwho shares my (?:views|values|positions|politics)\b/i,
  /\bviewpoint\b/i,
  /\bwhose (?:positions|policies) match\b/i,
  /\bwho agrees with me\b/i,
  /\bwhich candidate(?:'s|s)? views\b/i,
  /\bclosest to my (?:views|values|positions)\b/i,
];

export function isAlignmentRequest(message: string): boolean { return ALIGNMENT.some((pattern) => pattern.test(message)); }

function parse(text: string) {
  const question = visitorQuestion(text);
  const zip = question.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  const state = stateMentionedIn(question) ?? undefined;
  const number = question.match(/(?<!school\s)\bdistrict\s*#?(\d{1,2})\b/i)?.[1] ??
    question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1] ??
    (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`))?.[1] : undefined);
  const office: ChatRequest["office"] = number ? "house" : /\bgovernor\b/i.test(question) ? "governor" : askedChamber(question) ?? undefined;
  const cycle = cycleMentionedIn(question.replace(/\d{5}-\d{4}/g, "")) ?? undefined;
  return { state, office, zip, district: number?.padStart(2, "0"), cycle };
}

export function resolveEntities(message: string, asked: Partial<ChatRequest> = {}): ChatRequest {
  const current = parse(message);
  const prior = asked.history?.slice().reverse().filter(t => t.role === "user") .map(t => parse(t.text)).find(t => t.state || t.office || t.zip);
  const pinned = asked.raceId || asked.candidateId;
  const zip = (pinned ? asked.zip ?? current.zip : current.zip ?? (current.state ? undefined : asked.zip)) ?? (!current.state && !asked.state ? prior?.zip : undefined);
  const state = (pinned ? asked.state ?? stateFromRaceId(asked.raceId) ?? current.state : current.state ?? (current.zip && !asked.districts?.length ? undefined : asked.state)) ?? (!zip ? prior?.state : undefined);
  const inherit = !current.zip && (!state || state === prior?.state);
  const office = asked.office ?? chamberFromRaceId(asked.raceId) ?? current.office ?? (inherit ? prior?.office : undefined);
  const district = asked.raceId?.match(/house-..-(\d\d)$/)?.[1] ?? current.district ??
    (inherit && office === "house" ? prior?.district : undefined);
  const cycle = asked.cycle ?? asked.year ?? yearFromRaceId(asked.raceId) ?? current.cycle ?? (inherit ? prior?.cycle : undefined);
  const year = cycle ?? (state && isStateCode(state) ? stateConfig(state).cycle : stateConfig().cycle);
  const districts = asked.districts ?? (district && office === "house" ? [district] : undefined);
  const inferred = (state && office === "senate" ? `${year}-senate-${state}` :
    state && districts?.length === 1 && office === "house" ? `${year}-house-${state}-${districts[0]}` : undefined);
  const raceId = asked.raceId ?? (inferred && expectedRaceById(inferred) ? inferred : undefined);
  return { ...asked, message, zip, state, cycle, office, raceId, districts };
}
