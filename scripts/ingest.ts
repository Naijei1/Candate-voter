import { parseArgs } from "node:util";
import { syncCongress, refreshBreakdown } from "../src/lib/sync";
import { kyBallotSeed } from "../src/lib/view";
import { candidateStatesFromEnv } from "../src/lib/model";
import { createDynamoRepository, MemoryVoterRepository, type VoterRepository } from "../src/lib/store";
import { FecClient, fecApiKeyFromEnv, fecHourlyLimitFromEnv, runIngest } from "../src/lib/finance";

function positiveInt(value?: string) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

async function main([command, ...argv]: string[]) {
  if (command === "congress") return syncCongress(argv.includes("--check"));
  if (command === "fec-breakdown") return refreshBreakdown(argv);
  if (command !== "fec" && command !== "seed-ky") throw Error("Unknown ingest command");
  const flag = { type: "boolean", default: false } as const;
  const { values: args } = parseArgs({ args: argv, options: {
    "dry-run": flag, "reset-watermark": flag, help: flag, "max-pages": { type: "string" }, from: { type: "string" }
  } });
  if (args.help) return console.log("Usage: npm run ingest -- [--dry-run] [--max-pages N] [--from TIMESTAMP] [--reset-watermark]");
  const dryRun = args["dry-run"], maxPages = positiveInt(args["max-pages"]);
  if ("max-pages" in args && !maxPages) throw new Error("--max-pages requires a positive integer");
  if (args.from === "") throw new Error("--from requires a FEC load timestamp");
  const repo: VoterRepository = dryRun ? new MemoryVoterRepository() : createDynamoRepository();
  if (command === "seed-ky") {
    const { races, candidates } = kyBallotSeed();
    for (const race of races) await repo.upsertRace(race);
    const keptNewer = [];
    for (const person of candidates) if (await repo.upsertCandidate(person) === "kept-newer") keptNewer.push(person.candidateId);
    return console.log({ dryRun, races: races.length, candidates: candidates.length, keptNewer });
  }
  const fec = new FecClient({
    apiKey: fecApiKeyFromEnv(), baseUrl: process.env.FEC_API_BASE_URL,
    minDelayMs: positiveInt(process.env.FEC_MIN_DELAY_MS) ?? 250, hourlyLimit: fecHourlyLimitFromEnv(),
  });
  const summary = await runIngest({
    repo, fec, dryRun, maxPages, states: candidateStatesFromEnv(), resetWatermark: args["reset-watermark"],
    perPage: positiveInt(process.env.INGEST_PER_PAGE), minLoadTimestamp: args.from
  });
  console.log(JSON.stringify(summary, null, 2));
}
main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
