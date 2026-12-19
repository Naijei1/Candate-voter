import { parseArgs } from "node:util";
import { runCli } from "./_lib/cli";
import { candidateStatesFromEnv } from "../src/lib/data/model";
import { createDynamoRepository, MemoryVoterRepository, type VoterRepository } from "../src/lib/data/repository";
import { FecClient, fecApiKeyFromEnv, fecHourlyLimitFromEnv } from "../src/lib/finance/fec";
import { runIngest } from "../src/lib/ingest/index";

function positiveInt(value?: string) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

runCli(async () => {
  const flag = { type: "boolean", default: false } as const;
  const { values: args } = parseArgs({ options: {
    "dry-run": flag, "reset-watermark": flag, help: flag, "max-pages": { type: "string" }, from: { type: "string" }
  } });
  if (args.help) return console.log("Usage: npm run ingest -- [--dry-run] [--max-pages N] [--from TIMESTAMP] [--reset-watermark]");
  const dryRun = args["dry-run"], maxPages = positiveInt(args["max-pages"]);
  if ("max-pages" in args && !maxPages) throw new Error("--max-pages requires a positive integer");
  if (args.from === "") throw new Error("--from requires a FEC load timestamp");
  const repo: VoterRepository = dryRun ? new MemoryVoterRepository() : createDynamoRepository();
  const fec = new FecClient({
    apiKey: fecApiKeyFromEnv(),
    baseUrl: process.env.FEC_API_BASE_URL,
    minDelayMs: positiveInt(process.env.FEC_MIN_DELAY_MS) ?? 250,
    hourlyLimit: fecHourlyLimitFromEnv(),
  });
  const summary = await runIngest({
    repo, fec, dryRun, maxPages, states: candidateStatesFromEnv(), resetWatermark: args["reset-watermark"],
    perPage: positiveInt(process.env.INGEST_PER_PAGE), minLoadTimestamp: args.from
  });
  const proof = dryRun ? await readBack(repo, summary.cyclesTouched) : undefined;
  console.log(JSON.stringify({ summary, proof }, null, 2));
}, "Ingest failed");

async function readBack(repo: VoterRepository, cycles: number[]) {
  const races = [];
  for (const cycle of cycles) for (const race of await repo.listRacesByCycle(cycle)) {
    const rows = await repo.listCandidatesForRace(race.raceId);
    const candidates = await Promise.all(rows.slice(0, 3).map(async candidate => ({
      candidate, filings: await repo.listFilingsForCandidate(candidate.candidateId)
    })));
    races.push({ race, candidates });
    if (races.length === 5) return { watermark: await repo.getWatermark(), races };
  }
  return { watermark: await repo.getWatermark(), races };
}
