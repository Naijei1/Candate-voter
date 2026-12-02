import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  LEGISLATORS_CURRENT_URL,
  LEGISLATORS_SOCIAL_URL,
  buildCongressDataset,
  datasetProblems,
  type CongressDataset,
} from "../src/lib/congress/legislators";

/**
 * Refresh data/us-congressional-officeholders.json from the public
 * unitedstates/congress-legislators dataset.
 *
 *   npm run sync:congress            write the file when members changed
 *   npm run sync:congress -- --check exit 1 when the file is out of date
 *
 * The weekly GitHub Actions workflow runs this and opens a pull request
 * with the change. `retrievedAt` only moves when the member list changes,
 * so an unchanged week produces no diff.
 */

const OUT = path.join(process.cwd(), "data", "us-congressional-officeholders.json");

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "THE VOTE congress sync (+https://github.com/Naijei1/Candate-voter)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function readExisting(): Promise<CongressDataset | null> {
  try {
    return JSON.parse(await readFile(OUT, "utf8")) as CongressDataset;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const check = process.argv.includes("--check");
  const [current, social] = await Promise.all([fetchJson(LEGISLATORS_CURRENT_URL), fetchJson(LEGISLATORS_SOCIAL_URL)]);
  const next = buildCongressDataset({ current, social, retrievedAt: new Date().toISOString() });
  const problems = datasetProblems(next);
  if (problems.length > 0) throw new Error(`Refusing to write the dataset: ${problems.join("; ")}`);

  const existing = await readExisting();
  const unchanged = existing != null && JSON.stringify(existing.members) === JSON.stringify(next.members);
  const senators = next.members.filter((member) => member.office === "senate").length;
  const summary = `${next.members.length} members (${senators} senators, ${next.members.length - senators} representatives)`;
  if (unchanged) {
    console.log(`Up to date: ${summary}`);
    return;
  }
  if (check) {
    console.error(`Out of date: ${summary}. Run npm run sync:congress.`);
    process.exitCode = 1;
    return;
  }
  await writeFile(OUT, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${summary}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Congress sync failed");
  process.exitCode = 1;
});
