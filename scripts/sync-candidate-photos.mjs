import { syncCongress } from "./photos/congress.mjs";
import { syncGovernors } from "./photos/governors.mjs";
import { createHttp } from "./photos/http.mjs";
import { loadPeople } from "./photos/people.mjs";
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

const only = new Set((option("only") ?? "congress,governors").split(",").map((item) => item.trim()).filter(Boolean));
const ids = option("ids") ? new Set(option("ids").split(",").map((item) => item.trim()).filter(Boolean)) : null;
const http = createHttp({ refresh: flag("refresh"), offline: flag("offline") });
const store = readStore(root);
const people = await loadPeople(root, http);
const gaps = [];
const queued = [];

if (flag("report")) {
  const summary = writeReport(root, store, people, [], []);
  console.log(JSON.stringify(summary.counts));
  process.exit(0);
}

if (only.has("congress")) {
  gaps.push(...await syncCongress(root, http, store, [...people.members, ...people.former], { ids, dryRun: flag("dry-run") }));
}
if (only.has("governors")) {
  const result = await syncGovernors(root, http, store, people.governors, { ids, dryRun: flag("dry-run") });
  gaps.push(...result.gaps);
  queued.push(...result.queued);
}

if (!flag("dry-run")) {
  writeStore(root, store);
  prunePhotos(root, store);
}
const summary = writeReport(root, store, people, gaps, queued);
console.log(JSON.stringify({ ...summary.counts, gaps: gaps.length, queued: queued.length }));
if (gaps.length) console.log(JSON.stringify(gaps, null, 2));
