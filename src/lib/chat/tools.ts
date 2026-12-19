import schemas from "../../content/chat-tools.json";
import { censusZipDistricts } from "../geo/zip-districts";
import { isStateCode } from "../states";
import { pageRefreshAsOf, readIngestRefreshedAt } from "./freshness";
import { runUsHistory, runStateExecutives } from "./history-tools";
import { type ToolContext, type ToolOutput, ok, toolError, unavailable, partyPhrase, pageSource, asRecord } from "./tool-result";
import { listRaces, getRace, searchCandidates, getCandidate, listFilings, getFreshness, getCoverage } from "./filing-tools";
import { listOfficeholders, getIncomingCongress, getLocalOffices, getLocalGovernments, getKentuckyBallot } from "./state-tools";

export type { ToolContext } from "./tool-result";

type ToolSpec = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (input: Record<string, unknown>, ctx: ToolContext) => Promise<ToolOutput>;
};

async function lookupZip(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const zip = typeof input.zip === "string" ? input.zip.match(/^(\d{5})(?:-\d{4})?$/)?.[1] : null;
  if (!zip) return toolError("Use five ZIP digits.");
  try {
    const result = await (ctx.lookupZip ?? censusZipDistricts)(zip);
    const hit = result && isStateCode(result.state) ? result : null;
    const source = pageSource("U.S. Census Bureau", "https://tigerweb.geo.census.gov/", "unknown");
    const districts = hit?.districts ?? [];
    const split = districts.length > 1;
    return ok(hit ? 1 : 0, [source], [], {
      zip, state: hit?.state ?? null, districts, split, source,
      ...(split ? { note: "Enter a street address in the official voter lookup." } : {}),
    });
  } catch { return toolError("ZIP lookup unavailable."); }
}

export function defineTool(name: keyof typeof schemas, run: ToolSpec["run"], source: "static" | "filings" = "filings"): ToolSpec {
  if (source === "static") return { ...schemas[name], run };
  return { ...schemas[name], async run(input, ctx) {
    const refresh = readIngestRefreshedAt(ctx.repo);
    try {
      const result = await run(input, ctx);
      if (!result.ok) return result;
      const stamp = await refresh;
      const sources = result.sources.map(row => ({ ...row, as_of: pageRefreshAsOf(stamp, row.as_of, ctx.now) }));
      return { ...result, sources, content: transformRecords(result.content, row => {
        return typeof row.as_of === "string" ? { ...row, as_of: pageRefreshAsOf(stamp, row.as_of, ctx.now) } : row;
      }) as Record<string, unknown> };
    } catch (error) { return unavailable(name, error); }
  } };
}

const tools = [
  defineTool("lookup_zip", lookupZip, "static"),
  defineTool("list_races", listRaces),
  defineTool("get_race", getRace),
  defineTool("search_candidates", searchCandidates),
  defineTool("get_candidate", getCandidate),
  defineTool("list_filings", listFilings),
  defineTool("get_coverage", getCoverage),
  defineTool("get_freshness", getFreshness),
  defineTool("list_officeholders", listOfficeholders, "static"),
  defineTool("get_incoming_congress", getIncomingCongress, "static"),
  defineTool("get_local_offices", getLocalOffices, "static"),
  defineTool("get_local_governments", getLocalGovernments, "static"),
  defineTool("get_state_executives", async (input, ctx) => runStateExecutives(input, ctx.state), "static"),
  defineTool("get_us_history", async (input, ctx) => runUsHistory(input, ctx.root, ctx.now), "static"),
  defineTool("get_kentucky_ballot", getKentuckyBallot, "static"),
];

export const CHAT_TOOL_SPECS = tools.map((tool) => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema }));

export async function executeChatTool(name: string, input: unknown, ctx: ToolContext): Promise<ToolOutput> {
  const tool = tools.find((item) => item.name === name);
  if (!tool) return toolError("Unknown tool " + name);
  const record = asRecord(input);
  return record ? tool.run(record, ctx) : toolError("Tool input must be an object");
}

type Fields = Record<string, unknown>;

function transformRecords(value: unknown, apply: (row: Fields) => Fields): unknown {
  if (Array.isArray(value)) return value.map(item => transformRecords(item, apply));
  if (!value || typeof value !== "object") return value;
  const row: Fields = {};
  for (const [key, child] of Object.entries(value)) row[key] = transformRecords(child, apply);
  return apply(row);
}

export function modelToolContent(content: Fields): Fields {
  return transformRecords(content, row => {
    if (typeof row.scopeNote === "string") row.scopeNote = "Based on public FEC records. Filings so far are not a full ballot.";
    if (typeof row.partyLabel !== "string") return row;
    row.party = partyPhrase(row);
    delete row.partyLabel;
    delete row.partyCode;
    delete row.partyAffiliation;
    return row;
  }) as Fields;
}
