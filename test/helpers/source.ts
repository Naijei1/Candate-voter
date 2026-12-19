import { readFileSync } from "node:fs";

const views: Record<string, string> = {
  "states/[state]": "StateGuide",
  "races/[raceId]": "RaceGuide",
  "races/[raceId]/compare": "Comparison",
  "candidates/[candidateId]": "CandidateProfile",
  "local/[county]": "CountyGuide",
  officeholders: "Officeholders",
  history: "History",
  sources: "Sources",
  search: "Search",
};

export function pageSource(route: string) {
  return ["page", views[route]].map(name => readFileSync(`src/app/${route}/${name}.tsx`, "utf8")).join("\n");
}
