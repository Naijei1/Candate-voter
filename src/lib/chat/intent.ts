import { isStateCode } from "../states";
import { parseCycle } from "../data/cycles";
import { isPostalState, stateOptions } from "../data/states";
import { clarifyRaceMarkdown } from "./state-copy";
import type { ChatRequest } from "./types";

const RACE_ID = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/;

const BALLOT_ROSTER = /\b(?:who can (?:i|we) vote for|who(?:'s|’s| is)\s+on (?:my|our|the) ballot|what (?:am i|are we) voting for)\b/i;

const VAGUE_RUNNING: readonly RegExp[] = [
  /\bwho(?:'s|’s|s| is| are)\s+running\b/i,
  BALLOT_ROSTER,
  /\bwho are the candidates\b/i,
  /\bwhich candidates\b/i,
  /\bcandidates?\s+(?:are\s+)?running\b/i,
  /\bwho(?:'s|’s| is)\s+in the race\b/i,
  /\bwho(?:'s| has| have)?\s*filed\b/i,
  /\bwho is running\b/i,
];

const namedStates = stateOptions().filter(s => isStateCode(s.postal))
  .sort((a, b) => b.name.length - a.name.length)
  .map(s => ({ postal: s.postal, pattern: new RegExp(`\\b${s.name}\\b`, "i") }));

export function stateMentionedIn(message: string): string | null {
  return namedStates.find(s => s.pattern.test(message))?.postal ??
    message.match(/\b[A-Z]{2}\b/g)?.find(isStateCode) ?? null;
}

export function cycleMentionedIn(message: string): number | null {
  const match = /\b(?:19|20)\d{2}\b/.exec(message);
  if (!match) return null;
  return parseCycle(match[0]);
}

export function stateFromRaceId(raceId: string | null | undefined): string | null {
  if (!raceId) return null;
  const senate = /^(?:19|20)\d{2}-senate-([A-Z]{2})$/.exec(raceId);
  if (senate?.[1] && isPostalState(senate[1])) return senate[1];
  const house = /^(?:19|20)\d{2}-house-([A-Z]{2})-\d{2}$/.exec(raceId);
  if (house?.[1] && isPostalState(house[1])) return house[1];
  return null;
}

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
  if (!raceId) return null;
  if (/^(?:19|20)\d{2}-senate-[A-Z]{2}$/.test(raceId)) return "senate";
  if (/^(?:19|20)\d{2}-house-[A-Z]{2}-\d{2}$/.test(raceId)) return "house";
  if (/^(?:19|20)\d{2}-president$/.test(raceId)) return "president";
  return null;
}

export function yearFromRaceId(raceId: string | null | undefined): number | null {
  if (!raceId) return null;
  const match = /^((?:19|20)\d{2})-/.exec(raceId);
  if (!match?.[1]) return null;
  return parseCycle(match[1]);
}

export function isStatePanelMessage(message: string): boolean {
  const text = message.trim();
  return (
    /Stored (?:Senate and House|Senate|House|presidential) race ids/i.test(text) ||
    /^Page context:\s*browsing\b/i.test(text)
  );
}

export function isSingleContestScope(request: Pick<ChatRequest, "message" | "raceId">): boolean {
  const office = chamberFromRaceId(request.raceId);
  if (!request.raceId || !office) return false;
  if (!isStatePanelMessage(request.message)) return true;
  return askedChamber(request.message) === office;
}

export function isVagueRunningQuestion(message: string): boolean {
  const text = visitorQuestion(message).trim();
  if (RACE_ID.test(text)) return false;
  if (/\bpresidents?\b/i.test(text)) return false;
  return VAGUE_RUNNING.some((pattern) => pattern.test(text));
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

export function isAlignmentRequest(message: string): boolean {
  return ALIGNMENT.some((pattern) => pattern.test(message));
}

export const CLARIFY_RACE_MARKDOWN = clarifyRaceMarkdown();
