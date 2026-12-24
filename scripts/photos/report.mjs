import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { incomingPhotoKey } from "./incoming.mjs";
import { samePhotoName } from "./shared.mjs";
import { writeJson } from "./store.mjs";

function photoFor(store, id) {
  if (!id) return null;
  const key = store.photos[id] ? id : store.aliases[id];
  return key ? store.photos[key] ?? null : null;
}

function bucket(photo) {
  if (!photo) return "none";
  const method = photo.identity?.method;
  if (method === "reviewed") return "reviewed";
  if (method === "name-state-role") return "name";
  return "exact";
}

function tally(rows) {
  const counts = { exact: 0, name: 0, reviewed: 0, have: 0, total: rows.length };
  for (const photo of rows) {
    const kind = bucket(photo);
    if (kind === "none") continue;
    counts[kind] += 1;
    counts.have += 1;
  }
  return counts;
}

export function coverage(store, people) {
  const members = people.members.filter((row) => photoFor(store, row.bioguide));
  const current = new Set(people.members.map((row) => row.bioguide));
  const formerHave = Object.entries(store.photos).filter(([key, photo]) => photo.identity?.method === "bioguide" && !current.has(key)).length;
  const formerTotal = people.former.length || formerHave;
  const governors = people.governors.filter((row) => {
    const key = `gov-${row.state}`;
    const photo = photoFor(store, key) ?? store.photos[key];
    return photo && photo.name && row.name && photo.name.trim().toLowerCase() === row.name.trim().toLowerCase();
  });
  const campaigns = people.campaigns ?? [];
  const campaignPhotos = campaigns.map((row) => photoFor(store, row.candidateId));
  const money = (min) => tally(campaigns.flatMap((row, index) => (row.receipts >= min ? [campaignPhotos[index]] : [])));
  const incumbents = campaigns.flatMap((row, index) => (row.incumbent ? [campaignPhotos[index]] : []));
  const incoming = (people.incoming ?? []).filter((seat) => seat.status !== "pending" && seat.name);
  const incomingPhotos = incoming.map((seat) => {
    if (seat.bioguide) {
      const byBio = photoFor(store, seat.bioguide);
      if (byBio) return byBio;
    }
    const row = photoFor(store, incomingPhotoKey(seat));
    return row && samePhotoName(row.name, seat.name) ? row : null;
  });
  return {
    members: { have: members.length, total: people.members.length },
    former: { have: formerHave, total: formerTotal },
    governors: { have: governors.length, total: people.governors.length },
    campaigns: tally(campaignPhotos),
    raised100k: money(100000),
    raised1m: money(1000000),
    incumbents: tally(incumbents),
    incoming: tally(incomingPhotos),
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

function escape(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function localSrc(src) {
  if (!src) return "";
  return src.startsWith("/") ? `../../public${src}` : src;
}

function cards(rows) {
  return rows.map((row) => `<figure><img src="${escape(localSrc(row.src))}" alt="" width="160" height="200"><figcaption>${escape(row.state)} · ${escape(row.name)}<br>${escape(row.license ?? "missing")}<br>${escape(row.credit ?? "")}<br>${escape(row.evidence)}</figcaption></figure>`).join("");
}

function cmp(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sortQueue(rows) {
  return [...rows].map((row) => Object.fromEntries(Object.entries(row).sort(([a], [b]) => cmp(a, b)))).sort((a, b) => cmp(String(a.candidateId), String(b.candidateId)) || cmp(String(a.wikidata ?? ""), String(b.wikidata ?? "")) || cmp(String(a.reason), String(b.reason)));
}

export function writeReport(root, store, people, gaps, queued, options = {}) {
  const counts = coverage(store, people);
  const cache = join(root, ".cache", "photo-sync");
  mkdirSync(cache, { recursive: true });
  if (options.writeQueue) {
    const next = options.merge ? mergeQueue(readQueue(root), queued, options.scope) : queued;
    writeJson(join(root, "data", "photo-review-queue.json"), sortQueue(next));
  }
  const governors = people.governors.map((row) => {
    const key = `gov-${row.state}`;
    const canon = store.aliases[key] ?? key;
    const photo = store.photos[canon] ?? store.photos[key];
    return { state: row.state, name: row.name, key: canon, src: photo?.small ?? null, license: photo?.license ?? null, credit: photo?.credit ?? null, sourceUrl: photo?.sourceUrl ?? null, evidence: (photo?.identity?.evidence ?? []).join(" · ") };
  });
  const named = Object.entries(store.photos).filter(([, photo]) => photo.identity?.method === "name-state-role").sort(([a], [b]) => a.localeCompare(b)).map(([key, photo]) => ({
    state: photo.state,
    name: photo.name,
    key,
    src: photo.small,
    license: photo.license,
    credit: photo.credit,
    evidence: `${key} · ${(photo.identity?.evidence ?? []).join(" · ")}`,
  }));
  writeFileSync(join(cache, "review.html"), `<!doctype html><meta charset="utf-8"><title>Photo review</title><style>body{font:16px sans-serif;background:#14171A;color:#F5F6F7}figure{display:inline-block;width:180px;margin:8px;vertical-align:top}img{width:160px;height:200px;object-fit:cover;background:#283039}</style><h1>Governors</h1><p>${counts.governors.have} of ${counts.governors.total}</p>${cards(governors)}<h1>Name matches</h1><p>${named.length}</p>${cards(named)}`);
  const summary = { counts, gaps, queued: queued.length };
  writeJson(join(cache, "coverage.json"), summary);
  return summary;
}
