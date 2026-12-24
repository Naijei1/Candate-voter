import { syncFecIds, syncNames, loadCandidatePeople } from "./photos/candidates.mjs";
import { syncCongress } from "./photos/congress.mjs";
import { syncGovernors } from "./photos/governors.mjs";
import { createHttp } from "./photos/http.mjs";
import { syncIncoming } from "./photos/incoming.mjs";
import { loadLocalPeople, loadPeople } from "./photos/people.mjs";
import { writeReport } from "./photos/report.mjs";
import { prunePhotos, readStore, writeStore } from "./photos/store.mjs";
import { writeContactSheets } from "./photos/sheet.mjs";

const root = process.cwd();
const STAGES = ["congress", "governors", "fec-id", "names", "incoming"];

function flag(name) {
  return process.argv.includes(`--${name}`);
}

function option(name) {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
}

const store = readStore(root);

if (flag("report")) {
  const people = loadLocalPeople(root);
  const summary = writeReport(root, store, people, [], [], { writeQueue: false });
  console.log(JSON.stringify(summary.counts));
  process.exit(0);
}

const only = new Set((option("only") ?? STAGES.join(",")).split(",").map((item) => item.trim()).filter(Boolean));
const ids = option("ids") ? new Set(option("ids").split(",").map((item) => item.trim()).filter(Boolean)) : null;
const http = createHttp({ refresh: flag("refresh"), offline: flag("offline") });
const people = await loadPeople(root, http);
const gaps = [];
const queued = [];
const dryRun = flag("dry-run");
const refresh = flag("refresh");

let candidates = { campaigns: [], extras: [] };
try {
  if (only.has("congress")) {
    gaps.push(...await syncCongress(root, http, store, [...people.members, ...people.former], { ids, dryRun }));
  }
  if (only.has("governors")) {
    const result = await syncGovernors(root, http, store, people.governors, { ids, dryRun });
    gaps.push(...result.gaps);
    queued.push(...result.queued);
  }
  if (only.has("fec-id") || only.has("names") || only.has("incoming")) {
    candidates = await loadCandidatePeople(root, http, { refresh });
  }
  if (only.has("fec-id")) {
    const result = await syncFecIds(root, http, store, candidates, { ids, dryRun });
    gaps.push(...result.gaps);
    queued.push(...result.queued);
  }
  if (only.has("names")) {
    const result = await syncNames(root, http, store, candidates, { ids, dryRun });
    gaps.push(...result.gaps);
    queued.push(...result.queued);
  }
  if (only.has("incoming")) {
    const result = await syncIncoming(root, http, store, candidates, { ids, dryRun });
    gaps.push(...result.gaps);
    queued.push(...result.queued);
  }
} catch (error) {
  if (!dryRun) writeStore(root, store);
  throw error;
}

const complete = STAGES.every((stage) => only.has(stage));
const partial = Boolean(ids) || !complete;
if (!dryRun) {
  writeStore(root, store);
  if (!partial && !gaps.length) prunePhotos(root, store);
}
const scope = ids ?? (partial ? new Set([...only].flatMap((stage) => {
  if (stage === "governors") return people.governors.map((row) => `gov-${row.state}`);
  if (stage === "fec-id" || stage === "names") return [...candidates.campaigns, ...candidates.extras].map((row) => row.candidateId);
  if (stage === "incoming") return (people.incoming ?? []).flatMap((seat) => [seat.bioguide, seat.office === "senate" ? `inc120-${seat.state}-senate-${seat.senateClass ?? 0}` : `inc120-${seat.state}-house-${String(seat.district ?? 0).padStart(2, "0")}`]).filter(Boolean);
  return [...people.members, ...people.former].map((row) => row.bioguide);
})) : null);
const reportPeople = { ...people, campaigns: candidates.campaigns.length ? candidates.campaigns : people.campaigns, incoming: people.incoming };
const summary = writeReport(root, store, reportPeople, gaps, queued, { writeQueue: !dryRun, merge: partial, scope });
if (!dryRun && only.has("names")) {
  const sheets = await writeContactSheets(root, store, "/opt/cursor/artifacts/phase4");
  console.log(JSON.stringify({ sheets }));
}
console.log(JSON.stringify({ ...summary.counts, gaps: gaps.length, queued: queued.length }));
if (gaps.length) console.log(JSON.stringify(gaps.slice(0, 50), null, 2));
