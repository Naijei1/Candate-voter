import { expectedRaceById, houseDistrictCodes, isSingleSeat, isStateCode, stateFromParam, stateName } from "@/lib/client";

export type AskContext = { key: string; label: string; state?: string; raceId?: string; prompts: string[]; href: string };

export const RACE_PROMPTS = ["Who holds this seat now?", "Who filed to run for this seat?"];
export const MONEY_PROMPTS = ["Where can I see campaign money reported to the FEC?", "What campaign money does THE VOTE show?"];
export const COMPARE_PROMPTS = ["How do I open Compare for a race?", "What is on a federal race page?"];

const STATE_QUERY = ["/finance", "/compare", "/news", "/races", "/candidates", "/officeholders", "/local"];

export function askPlaceIntro(state?: string | null): string {
  if (!state) return "Ask about candidates, members of Congress, local offices and elections in all 50 states.";
  return `Ask about candidates, members of Congress, local offices and elections in ${stateName(state)}.`;
}

export function statePrompts(code: string): string[] {
  const name = stateName(code);
  const house = houseDistrictCodes(code).length === 1 ? `${name}'s at-large U.S. House seat` : `the U.S. House in ${name}`;
  return [`Who are ${name}'s U.S. Senators?`, `Who has filed to run for ${house}?`, `What local offices do voters elect in ${name}?`, `Who is ${name}'s governor?`];
}

export function raceLabel(raceId: string): string | null {
  const race = expectedRaceById(raceId);
  if (!race?.state) return null;
  if (race.office === "senate") return `${stateName(race.state)} Senate`;
  if (race.district === "00" && isSingleSeat(race.state)) return `${stateName(race.state)} at-large`;
  return `${race.state} District ${Number(race.district)}`;
}

export function raceContext(id: string | null | undefined): AskContext | null {
  if (!id) return null;
  const race = expectedRaceById(id);
  if (!race?.state) return null;
  const label = raceLabel(race.raceId);
  if (!label) return null;
  return { key: `race:${race.raceId}`, label, state: race.state, raceId: race.raceId, prompts: RACE_PROMPTS, href: `/ask?race=${encodeURIComponent(race.raceId)}` };
}

export function askHref(context: Pick<AskContext, "raceId" | "state">, question?: string): string {
  const params = new URLSearchParams();
  if (context.raceId) params.set("race", context.raceId);
  else if (context.state) params.set("state", context.state);
  if (question?.trim()) params.set("q", question.trim());
  const query = params.toString();
  return query ? `/ask?${query}` : "/ask";
}

function stateContext(code: string): AskContext {
  return { key: `state:${code}`, label: stateName(code), state: code, prompts: statePrompts(code), href: askHref({ state: code }) };
}

function nationalContext(national: string[]): AskContext {
  return { key: "national", label: "THE VOTE AI", prompts: national, href: "/ask" };
}

function pathState(slug: string): string | null {
  const code = slug.toUpperCase();
  return isStateCode(code) ? code : null;
}

export function askContext(pathname: string, search: string, national: string[]): AskContext {
  const path = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const raceMatch = /^\/races\/([^/]+)(?:\/compare)?$/.exec(path);
  if (raceMatch) {
    const race = raceContext(decodeURIComponent(raceMatch[1] ?? ""));
    if (race) return race;
  }
  const stateMatch = /^\/states\/([a-z]{2})(?:\/ballot)?$/.exec(path);
  if (stateMatch) {
    const code = pathState(stateMatch[1] ?? "");
    if (code) return stateContext(code);
  }
  if (/^\/local\/[^/]+$/.test(path)) return stateContext("KY");
  const queryState = stateFromParam(params.get("state"));
  if (queryState && STATE_QUERY.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) return stateContext(queryState);
  if (path === "/finance" || path.startsWith("/finance/")) {
    return { key: "finance", label: "Campaign money", prompts: [...MONEY_PROMPTS, ...national], href: "/ask" };
  }
  if (path === "/compare") {
    return { key: "compare", label: "Compare candidates", prompts: [...COMPARE_PROMPTS, ...national], href: "/ask" };
  }
  if (path === "/candidates" || path.startsWith("/candidates/")) {
    return { key: "candidates", label: "Candidates", prompts: national, href: "/ask" };
  }
  return nationalContext(national);
}

export function askQuestionToken(question: string, questionId = 0): string {
  return `${questionId}:${question}`;
}
