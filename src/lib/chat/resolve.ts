import { stateConfig } from "../states";
import { askedChamber, chamberFromRaceId, cycleMentionedIn, stateFromRaceId, stateMentionedIn, visitorQuestion, yearFromRaceId } from "./intent";
import type { ChatRequest } from "./types";

function parse(text: string) {
  const question = visitorQuestion(text);
  const zip = question.match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  const state = stateMentionedIn(question) ?? undefined;
  const number = question.match(/\bdistrict\s*#?(\d{1,2})\b/i)?.[1] ??
    question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1] ??
    (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`))?.[1] : undefined);
  const office: ChatRequest["office"] = number ? "house" :
    /\bgovernor\b/i.test(question) ? "governor" : askedChamber(question) ?? undefined;
  const cycle = cycleMentionedIn(question.replace(/\d{5}-\d{4}/g, "")) ?? undefined;
  return { state, office, zip, district: number?.padStart(2, "0"), cycle };
}

export function resolveEntities(message: string, asked: Partial<ChatRequest> = {}): ChatRequest {
  const current = parse(message);
  const prior = asked.history?.slice().reverse().filter(t => t.role === "user")
    .map(t => parse(t.text)).find(t => t.state || t.office || t.zip);
  const zip = asked.zip ?? current.zip ?? (!current.state && !asked.state ? prior?.zip : undefined);
  const state = asked.state ?? stateFromRaceId(asked.raceId) ?? current.state ?? (!zip ? prior?.state : undefined);
  const inherit = !current.zip && (!state || state === prior?.state);
  const office = asked.office ?? chamberFromRaceId(asked.raceId) ?? current.office ?? (inherit ? prior?.office : undefined);
  const district = asked.raceId?.match(/house-..-(\d\d)$/)?.[1] ?? current.district ??
    (inherit && office === "house" ? prior?.district : undefined);
  const cycle = asked.cycle ?? asked.year ?? yearFromRaceId(asked.raceId) ?? current.cycle ?? (inherit ? prior?.cycle : undefined);
  const year = cycle ?? stateConfig().cycle;
  const districts = asked.districts ?? (district && office === "house" ? [district] : undefined);
  const raceId = asked.raceId ?? (state && office === "senate" ? `${year}-senate-${state}` :
    state && districts?.length === 1 && office === "house" ? `${year}-house-${state}-${districts[0]}` : undefined);
  return { ...asked, message, zip, state, cycle, office, raceId, districts };
}
