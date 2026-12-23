import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const notes = JSON.parse(readFileSync(resolve(root, "data/affects-me-notes.json"), "utf8"));
const profiles = JSON.parse(readFileSync(resolve(root, "data/ky-profiles.json"), "utf8"));

function lawUrls() {
  const map = new Map();
  for (const person of Object.values(profiles.candidates)) {
    for (const vote of person.votes ?? []) {
      map.set(`${vote.bill}#${vote.roll}`, vote.lawUrl);
    }
  }
  return map;
}

function normalize(raw) {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function claimsOf(note) {
  const rows = [];
  for (const key of ["answer", "why", "changes", "who", "effective", "costs", "eligible", "exempt", "todo"]) {
    if (note[key]) rows.push([key, note[key]]);
  }
  for (const [i, effect] of (note.effects ?? []).entries()) rows.push([`effects[${i}]`, effect]);
  return rows;
}

const urls = lawUrls();
const cache = new Map();
let failed = 0;

for (const note of notes.notes) {
  const key = `${note.bill}#${note.roll}`;
  const url = urls.get(key);
  if (!url) {
    console.error(`missing lawUrl for ${key}`);
    failed += 1;
    continue;
  }
  if (!cache.has(url)) {
    const response = await fetch(url, { headers: { accept: "application/xml,text/xml", "user-agent": "candate-voter" } });
    if (!response.ok) {
      console.error(`fetch failed ${response.status} ${url}`);
      failed += 1;
      cache.set(url, "");
      continue;
    }
    cache.set(url, normalize(await response.text()));
  }
  const text = cache.get(url);
  if (!text) continue;
  for (const [field, claim] of claimsOf(note)) {
    if (!claim.quote) continue;
    const quote = normalize(claim.quote);
    if (!text.includes(quote)) {
      console.error(`quote missing ${note.bill} ${field}: ${claim.quote}`);
      failed += 1;
    }
  }
}

if (failed) {
  console.error(`${failed} quote checks failed`);
  process.exit(1);
}
console.log(`verified ${notes.notes.length} notes`);
