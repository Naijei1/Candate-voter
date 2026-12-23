import { syncCongress } from "./photos/congress.mjs";
import { syncGovernors } from "./photos/governors.mjs";
import { createHttp } from "./photos/http.mjs";
import { loadLocalPeople, loadPeople } from "./photos/people.mjs";
import { writeReport } from "./photos/report.mjs";
import { prunePhotos, readStore, writeStore } from "./photos/store.mjs";

const root = process.cwd();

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

const only = new Set((option("only") ?? "congress,governors").split(",").map((item) => item.trim()).filter(Boolean));
const ids = option("ids") ? new Set(option("ids").split(",").map((item) => item.trim()).filter(Boolean)) : null;
const http = createHttp({ refresh: flag("refresh"), offline: flag("offline") });
const people = await loadPeople(root, http);
const gaps = [];
const queued = [];
const dryRun = flag("dry-run");

if (only.has("congress")) {
  gaps.push(...await syncCongress(root, http, store, [...people.members, ...people.former], { ids, dryRun }));
}
if (only.has("governors")) {
  const result = await syncGovernors(root, http, store, people.governors, { ids, dryRun });
  gaps.push(...result.gaps);
  queued.push(...result.queued);
}

const partial = Boolean(ids) || !(only.has("congress") && only.has("governors"));
if (!dryRun) {
  writeStore(root, store);
  if (!partial && !gaps.length) prunePhotos(root, store);
}
const scope = ids ?? (partial ? new Set([...only].flatMap((stage) => stage === "governors" ? people.governors.map((row) => `gov-${row.state}`) : [...people.members, ...people.former].map((row) => row.bioguide))) : null);
const summary = writeReport(root, store, people, gaps, queued, { writeQueue: !dryRun, merge: partial, scope });
console.log(JSON.stringify({ ...summary.counts, gaps: gaps.length, queued: queued.length }));
if (gaps.length) console.log(JSON.stringify(gaps, null, 2));
