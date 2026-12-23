import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { writeJson } from "./store.mjs";

export function coverage(store, people) {
  const members = people.members.filter((row) => store.photos[row.bioguide] || store.aliases[row.bioguide]);
  const current = new Set(people.members.map((row) => row.bioguide));
  const formerHave = Object.entries(store.photos).filter(([key, photo]) => photo.identity?.method === "bioguide" && !current.has(key)).length;
  const formerTotal = people.former.length || formerHave;
  const governors = people.governors.filter((row) => {
    const key = `gov-${row.state}`;
    const canon = store.aliases[key] ?? key;
    const photo = store.photos[canon] ?? store.photos[key];
    return photo && photo.name && row.name && photo.name.trim().toLowerCase() === row.name.trim().toLowerCase();
  });
  return {
    members: { have: members.length, total: people.members.length },
    former: { have: formerHave, total: formerTotal },
    governors: { have: governors.length, total: people.governors.length },
  };
}

function readQueue(root) {
  const path = join(root, "data", "photo-review-queue.json");
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, "utf8"));
}

export function mergeQueue(existing, incoming, scope) {
  if (!scope) return incoming;
  const keep = existing.filter((row) => !scope.has(row.candidateId) && !scope.has(row.state));
  return [...keep, ...incoming];
}

function localSrc(src) {
  if (!src) return "";
  return src.startsWith("/") ? `../../public${src}` : src;
}

export function writeReport(root, store, people, gaps, queued, options = {}) {
  const counts = coverage(store, people);
  const cache = join(root, ".cache", "photo-sync");
  mkdirSync(cache, { recursive: true });
  if (options.writeQueue) {
    const next = options.merge ? mergeQueue(readQueue(root), queued, options.scope) : queued;
    writeJson(join(root, "data", "photo-review-queue.json"), next);
  }
  const rows = people.governors.map((row) => {
    const key = `gov-${row.state}`;
    const canon = store.aliases[key] ?? key;
    const photo = store.photos[canon] ?? store.photos[key];
    return { state: row.state, name: row.name, key: canon, src: photo?.small ?? null, license: photo?.license ?? null, credit: photo?.credit ?? null, sourceUrl: photo?.sourceUrl ?? null, evidence: (photo?.identity?.evidence ?? []).join(" · ") };
  });
  const cards = rows.map((row) => `<figure><img src="${localSrc(row.src)}" alt="" width="160" height="200"><figcaption>${row.state} · ${row.name}<br>${row.license ?? "missing"}<br>${row.credit ?? ""}<br>${row.evidence}</figcaption></figure>`).join("");
  writeFileSync(join(cache, "review.html"), `<!doctype html><meta charset="utf-8"><title>Governor photos</title><style>body{font:16px sans-serif;background:#14171A;color:#F5F6F7}figure{display:inline-block;width:180px;margin:8px;vertical-align:top}img{width:160px;height:200px;object-fit:cover;background:#283039}</style><h1>Governors</h1><p>${counts.governors.have} of ${counts.governors.total}</p>${cards}`);
  const summary = { counts, gaps, queued: queued.length };
  writeJson(join(cache, "coverage.json"), summary);
  return summary;
}
