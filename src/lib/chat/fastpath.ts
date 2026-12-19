import { CONGRESS_SOURCE } from "../congress/officeholders";
import { expectedRaceById } from "../data/expected-races";
import { kyBallot, KY_BALLOT_CHECKED, KY_BALLOT_SOURCES } from "../site/ky-ballot";
import { isStateCode, stateConfig } from "../states";
import { isAlignmentRequest, visitorQuestion } from "./intent";
import { affiliationSubject } from "./party-affiliation";
import { buildRoster, indexedPerson } from "./roster";
import type { ToolContext } from "./tools";
import type { ChatAnswer, ChatRequest, ChatSource } from "./types";

const ballotSource = KY_BALLOT_SOURCES[0];
const rosterQuestion = /\b(?:running|on (?:my|the|our) ballot|who are the candidates|who ran|who was on the ballot)\b/i;
const otherIntent = /\b(?:compare|primary|won|results|polls|why|policy|positions?|support|versus|against|how many|state senate|state house|mayor|council|school board|judge|sheriff|county|city|amendment|measure|referendum|ballot question)\b/i;

function raceIds(q: ChatRequest, year: number) {
  if (q.raceId) return [q.raceId];
  if (!q.zip || !q.districts || (q.office && q.office !== "house")) return [];
  const house = q.districts.map(d => `${year}-house-${q.state}-${d}`);
  return q.office === "house" ? house : [`${year}-senate-${q.state}`, ...house];
}

function fecSearch(id: string) {
  const [year, office, state, district] = id.split("-");
  const query = new URLSearchParams({ election_year: year, office: office === "house" ? "H" : "S", state });
  if (district) query.set("district", district);
  return "https://www.fec.gov/data/candidates/?" + query;
}

export async function fastAnswer(q: ChatRequest, ctx: ToolContext): Promise<ChatAnswer | null> {
  const question = visitorQuestion(q.message);
  if (isAlignmentRequest(question)) return null;
  const sources: ChatSource[] = [];
  function link(title: string, url: string, as_of = "unknown") {
    if (!sources.some(s => s.url === url)) sources.push({ title, url, as_of });
    return `[${title}](${url})`;
  }
  function answer(text: string, outcome: ChatAnswer["outcome"] = "answered"): ChatAnswer {
    sources.sort((a, b) => Number(b.url.startsWith("/")) - Number(a.url.startsWith("/")));
    return { answer_markdown: text, sources, refused: false, outcome };
  }

  const subject = affiliationSubject(question);
  if (subject && !/\b(?:was|did)\b/i.test(question)) {
    const person = indexedPerson(subject, ctx.now);
    if (!person || person.party === "Write-in") return null;
    const page = "state" in person
      ? link(person.name, "/states/" + person.state.toLowerCase())
      : link(person.name, "/candidates/" + person.id);
    const source = "state" in person
      ? link("Congressional records", person.url ?? CONGRESS_SOURCE.href, CONGRESS_SOURCE.retrievedAt)
      : link(ballotSource.name, ballotSource.url, KY_BALLOT_CHECKED);
    return answer(`${page} — ${person.party}. ${source}`);
  }

  if (otherIntent.test(question)) return null;
  const incumbent = /\b(?:incumbent|represents|holds this seat)\b/i.test(question);
  const roster = rosterQuestion.test(question);
  if (q.zip && !q.districts?.length && !q.raceId && (roster || incumbent)) {
    return answer("I couldn’t match this ZIP to a district. Check the ZIP or [browse state records](/states).", "no_match");
  }
  if (!q.state || !isStateCode(q.state)) return null;
  const state = stateConfig(q.state);
  const ballot = q.raceId && kyBallot(q.raceId);
  if (ballot && /\braised?\b/i.test(question) && /\b(most|each|all)\b/i.test(question)) {
    const rows = ballot.people.flatMap(p => p.finance ? [{ name: p.name, ...p.finance }] : [])
      .sort((a, b) => b.receipts - a.receipts);
    if (!rows.length) return null;
    const header = link("Federal Election Commission receipts", "/races/" + ballot.raceId);
    const amounts = rows.map(r => {
      const total = r.receipts.toLocaleString("en-US", { style: "currency", currency: "USD" });
      return `- ${r.name} — ${total} through ${r.coverageEnd}. ${link(r.sourceLabel, r.sourceUrl, r.coverageEnd)}`;
    });
    return answer(`${header}, highest first. Committee reports and candidate totals cover different accounts.\n\n${amounts.join("\n")}`);
  }
  if (!incumbent && !roster) return null;
  const year = q.cycle ?? state.cycle;
  const races = raceIds(q, year).filter(id => expectedRaceById(id));
  if (!races.length) return null;
  const lines = [link(state.name + " elections", "/states/" + state.slug)];
  if (q.zip && q.districts?.length) {
    lines.push(link("ZIP " + q.zip, "https://tigerweb.geo.census.gov/"));
    if (q.districts.length > 1) {
      lines.push("This ZIP spans several districts. Enter your street address in the " +
        link("official voter lookup", state.voterInfo.href) + " to check yours.");
    }
  }
  let gap = false;
  for (const id of races) {
    const [, office, code, district] = id.split("-");
    const title = office === "house" ? `U.S. House ${code}-${district}` : "U.S. Senate";
    lines.push("## " + link(year + " " + title, "/races/" + id));
    const records = await buildRoster(id, ctx, kyBallot(id) || incumbent ? [] : undefined);
    if (incumbent || !records.candidates.length) {
      for (const p of records.incumbents) {
        const member = link(p.name, p.url ?? CONGRESS_SOURCE.href, CONGRESS_SOURCE.retrievedAt);
        lines.push(`Current officeholder — ${member} (${p.party}).`);
      }
      if (incumbent && records.incumbents.length) continue;
      gap = true;
      lines.push(incumbent ? "The current officeholder record is missing." : "Candidate records are missing here. Filings may exist.");
    }
    if (records.coverage === "complete") {
      lines.push(link("General election ballot", ballotSource.url, KY_BALLOT_CHECKED));
    } else {
      lines.push(link("Federal Election Commission (FEC) Form 2 filings", fecSearch(id)) + " do not confirm ballot status.");
    }
    lines.push(records.candidates.map(p => {
      const name = link(p.displayName, "/candidates/" + p.candidateId);
      if (p.status === "write_in") return `- ${name} — write-in`;
      const party = p.partyLabel.replace(/^(Republican|Democratic|Libertarian) Party$/, "$1");
      return `- ${name} — ${party} ${p.status.replace("_", " ")}`;
    }).join("\n"));
  }
  return answer(lines.join("\n\n"), gap ? "coverage_gap" : "answered");
}
