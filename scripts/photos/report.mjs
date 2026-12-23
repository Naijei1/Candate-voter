import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { writeJson } from "./store.mjs";

export function coverage(store, people) {
  const members = people.members.filter((row) => store.photos[row.bioguide] || store.aliases[row.bioguide]);
  const former = people.former.filter((row) => store.photos[row.bioguide]);
  const governors = people.governors.filter((row) => {
    const key = `gov-${row.state}`;
    const canon = store.aliases[key] ?? key;
    const photo = store.photos[canon] ?? store.photos[key];
    return photo && photo.name && row.name && photo.name.trim().toLowerCase() === row.name.trim().toLowerCase();
  });
  return {
    members: { have: members.length, total: people.members.length },
    former: { have: former.length, total: people.former.length },
    governors: { have: governors.length, total: people.governors.length },
  };
}

export function writeReport(root, store, people, gaps, queued) {
  const counts = coverage(store, people);
  const cache = join(root, ".cache", "photo-sync");
  mkdirSync(cache, { recursive: true });
  writeJson(join(root, "data", "photo-review-queue.json"), queued);
  const rows = people.governors.map((row) => {
    const key = `gov-${row.state}`;
    const canon = store.aliases[key] ?? key;
    const photo = store.photos[canon] ?? store.photos[key];
    return { state: row.state, name: row.name, key: canon, src: photo?.small ?? null, license: photo?.license ?? null, credit: photo?.credit ?? null, sourceUrl: photo?.sourceUrl ?? null };
  });
  const cards = rows.map((row) => `<figure><img src="${row.src ?? ""}" alt="" width="160" height="200"><figcaption>${row.state} · ${row.name}<br>${row.license ?? "missing"}<br>${row.credit ?? ""}</figcaption></figure>`).join("");
  writeFileSync(join(cache, "review.html"), `<!doctype html><meta charset="utf-8"><title>Governor photos</title><style>body{font:16px sans-serif;background:#14171A;color:#F5F6F7}figure{display:inline-block;width:180px;margin:8px;vertical-align:top}img{width:160px;height:200px;object-fit:cover;background:#283039}</style><h1>Governors</h1><p>${counts.governors.have} of ${counts.governors.total}</p>${cards}`);
  const summary = { counts, gaps, queued: queued.length };
  writeJson(join(cache, "coverage.json"), summary);
  return summary;
}
