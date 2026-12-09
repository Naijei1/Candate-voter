import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  COMMITTEES_URL,
  COMMITTEE_MEMBERSHIP_URL,
  buildCommitteeDataset,
  committeeProblems,
  resolveCongress,
  serializeCommitteeDataset,
  type CommitteeDataset,
} from "../src/lib/congress/committee-build";
import {
  LEGISLATORS_CURRENT_URL,
  LEGISLATORS_SOCIAL_URL,
  buildCongressDataset,
  datasetProblems,
  type CongressDataset,
} from "../src/lib/congress/legislators";
import { incomingHandoverMessage } from "../src/lib/congress/incoming";

/**
 * Refresh the Congress data from the public unitedstates/congress-legislators dataset:
 *
 *   data/us-congressional-officeholders.json  current members and their official social accounts
 *   data/congressional-committees.json        committee and subcommittee assignments and roles
 *
 *   npm run sync:congress            write the files that changed
 *   npm run sync:congress -- --check exit 1 when a file is out of date
 *
 * The weekly GitHub Actions workflow runs this and opens a pull request with the change.
 * `retrievedAt` only moves when the content changes, so an unchanged week produces no diff.
 * After Jan. 3, 2027 the same run also reports whether data/incoming-congress-120.json can be retired.
 */

const DATA = path.join(process.cwd(), "data");
const MEMBERS_OUT = path.join(DATA, "us-congressional-officeholders.json");
const COMMITTEES_OUT = path.join(DATA, "congressional-committees.json");

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "THE VOTE congress sync (+https://github.com/Naijei1/Candate-voter)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function readExisting<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const check = process.argv.includes("--check");
  const now = new Date();
  const retrievedAt = now.toISOString();
  const [current, social, committees, membership] = await Promise.all([
    fetchJson(LEGISLATORS_CURRENT_URL),
    fetchJson(LEGISLATORS_SOCIAL_URL),
    fetchJson(COMMITTEES_URL),
    fetchJson(COMMITTEE_MEMBERSHIP_URL),
  ]);

  const members = buildCongressDataset({ current, social, retrievedAt });
  const memberProblems = datasetProblems(members);
  if (memberProblems.length > 0) throw new Error(`Refusing to write the member dataset: ${memberProblems.join("; ")}`);
  const existingMembers = await readExisting<CongressDataset>(MEMBERS_OUT);
  const existingGroups = await readExisting<CommitteeDataset>(COMMITTEES_OUT);
  const draft = buildCommitteeDataset({ committees, membership, members: members.members, congress: 0, retrievedAt });
  // Keep the checked-in Congress label until the upstream assignments have actually changed over.
  const groups = { ...draft, congress: resolveCongress({ existing: existingGroups, next: draft, now }) };
  const groupProblems = committeeProblems(groups);
  if (groupProblems.length > 0) throw new Error(`Refusing to write the committee dataset: ${groupProblems.join("; ")}`);

  const membersSame = existingMembers != null && JSON.stringify(existingMembers.members) === JSON.stringify(members.members);
  const groupsSame =
    existingGroups != null &&
    existingGroups.congress === groups.congress &&
    JSON.stringify(existingGroups.committees) === JSON.stringify(groups.committees) &&
    JSON.stringify(existingGroups.memberships) === JSON.stringify(groups.memberships);

  const senators = members.members.filter((member) => member.office === "senate").length;
  const summary = `${members.members.length} members (${senators} senators, ${members.members.length - senators} representatives), ${groups.committees.length} committees, assignments for ${Object.keys(groups.memberships).length} members`;
  const handover = incomingHandoverMessage(members.members, now);
  if (handover) console.log(handover);

  if (membersSame && groupsSame) {
    console.log(`Up to date: ${summary}`);
    return;
  }
  if (check) {
    console.error(`Out of date: ${summary}. Run npm run sync:congress.`);
    process.exitCode = 1;
    return;
  }
  if (!membersSame) await writeFile(MEMBERS_OUT, `${JSON.stringify(members, null, 2)}\n`);
  if (!groupsSame) await writeFile(COMMITTEES_OUT, serializeCommitteeDataset(groups));
  console.log(`Wrote ${[!membersSame ? path.relative(process.cwd(), MEMBERS_OUT) : null, !groupsSame ? path.relative(process.cwd(), COMMITTEES_OUT) : null].filter(Boolean).join(" and ")}: ${summary}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Congress sync failed");
  process.exitCode = 1;
});
