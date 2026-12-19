import { fetchJson } from "./site";

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { COMMITTEES_URL, COMMITTEE_MEMBERSHIP_URL, buildCommitteeDataset, committeeProblems, resolveCongress, serializeCommitteeDataset, type CommitteeDataset, LEGISLATORS_CURRENT_URL, LEGISLATORS_SOCIAL_URL, buildCongressDataset, datasetProblems, type CongressDataset, incomingHandoverMessage } from "./officials";

const DATA = path.join(process.cwd(), "data");
const MEMBERS_OUT = path.join(DATA, "us-congressional-officeholders.json");
const COMMITTEES_OUT = path.join(DATA, "congressional-committees.json");

async function fetchCongress(url: string): Promise<unknown> {
  return fetchJson(url, {
    responseError: async response => new Error(`${url} returned ${response.status}`),
    headers: { accept: "application/json", "user-agent": "THE VOTE congress sync (+https://github.com/Naijei1/Candate-voter)" },
    signal: AbortSignal.timeout(30_000),
  });
}

async function readExisting<T>(file: string): Promise<T | null> {
  try { return JSON.parse(await readFile(file, "utf8")) as T; }
  catch { return null; }
}

export async function syncCongress(check: boolean) {
  const now = new Date();
  const retrievedAt = now.toISOString();
  const [current, social, committees, membership] = await Promise.all([
    LEGISLATORS_CURRENT_URL, LEGISLATORS_SOCIAL_URL, COMMITTEES_URL, COMMITTEE_MEMBERSHIP_URL
  ].map(fetchCongress));
  const members = buildCongressDataset({ current, social, retrievedAt });
  const memberProblems = datasetProblems(members);
  if (memberProblems.length > 0) throw new Error(`Refusing to write the member dataset: ${memberProblems.join("; ")}`);
  const existingMembers = await readExisting<CongressDataset>(MEMBERS_OUT);
  const existingGroups = await readExisting<CommitteeDataset>(COMMITTEES_OUT);
  const draft = buildCommitteeDataset({ committees, membership, members: members.members, congress: 0, retrievedAt });
  const groups = { ...draft, congress: resolveCongress({ existing: existingGroups, next: draft, now }) };
  const groupProblems = committeeProblems(groups);
  if (groupProblems.length > 0) throw new Error(`Refusing to write the committee dataset: ${groupProblems.join("; ")}`);

  const membersSame = existingMembers != null && JSON.stringify(existingMembers.members) === JSON.stringify(members.members);
  const groupsSame =
    existingGroups != null && existingGroups.congress === groups.congress &&
    JSON.stringify(existingGroups.committees) === JSON.stringify(groups.committees) &&
    JSON.stringify(existingGroups.memberships) === JSON.stringify(groups.memberships);

  const senators = members.members.filter((member) => member.office === "senate").length;
  const summary = `${members.members.length} members (${senators} senators, ${members.members.length - senators} representatives), ${groups.committees.length} committees, assignments for ${Object.keys(groups.memberships).length} members`;
  const handover = incomingHandoverMessage(members.members, now);
  if (handover) console.log(handover);

  if (membersSame && groupsSame) return console.log(`Up to date: ${summary}`);
  if (check) throw new Error(`Out of date: ${summary}. Run npm run sync:congress.`);
  if (!membersSame) await writeFile(MEMBERS_OUT, `${JSON.stringify(members, null, 2)}\n`);
  if (!groupsSame) await writeFile(COMMITTEES_OUT, serializeCommitteeDataset(groups));
  console.log(`Wrote ${[!membersSame ? path.relative(process.cwd(), MEMBERS_OUT) : null, !groupsSame ? path.relative(process.cwd(), COMMITTEES_OUT) : null].filter(Boolean).join(" and ")}: ${summary}`);
}


import { readFileSync, writeFileSync } from "node:fs";

import feed from "../../data/ky-fec-feed-finance.json";
import { breakdownFromTotals, type FundingBreakdown, FecClient, fecApiKeyFromEnv } from "./finance";

import { stateConfig } from "./model";

const OUT = path.join(process.cwd(), "data", "ky-fec-breakdown.json");
const CYCLE = stateConfig("KY").cycle;

type RawRow = { candidateId: string; committeeId: string; name: string; results?: Record<string, unknown>[] };

export async function refreshBreakdown(args: string[]) {
  const rawIndex = args.indexOf("--from-raw");
  const retrievedAt = new Date().toISOString().slice(0, 10);
  let rows: FundingBreakdown[];

  if (rawIndex >= 0) {
    const file = args[rawIndex + 1];
    if (!file) throw new Error("--from-raw needs a file path.");
    const raw = JSON.parse(readFileSync(file, "utf8")) as RawRow[];
    const dated = args.includes("--retrieved") ? args[args.indexOf("--retrieved") + 1] : retrievedAt;
    rows = raw.map((row) =>
      breakdownFromTotals({ ...row, cycle: CYCLE, totals: row.results?.[0] ?? null, retrievedAt: dated }),
    );
  } else {
    const client = new FecClient({ apiKey: fecApiKeyFromEnv(), minDelayMs: 400 });
    rows = [];
    for (const committee of feed.committees) {
      const totals = await client.getCommitteeTotals(committee.committeeId, CYCLE);
      rows.push(breakdownFromTotals({ ...committee, cycle: CYCLE, totals, retrievedAt }));
    }
  }

  const latest = rows.map((row) => row.retrievedAt).sort().at(-1) ?? retrievedAt;
  writeFileSync(OUT, `${JSON.stringify({ cycle: CYCLE, retrievedAt: latest, rows }, null, 1)}\n`);
  console.log(`Wrote ${rows.length} committees to ${path.relative(process.cwd(), OUT)}.`);
}
