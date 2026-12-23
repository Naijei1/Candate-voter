import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { photoReviews } from "../src/lib/photos";

const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  photos: Record<string, { state: string; identity: { method: string; bioguide?: string; fecIds?: string[]; officeIds?: string[]; wikidata?: string; evidence: string[] } }>;
};
const holders = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as Array<{ bioguide: string; state: string; fecIds: string[] }> | { members: Array<{ bioguide: string; state: string; fecIds: string[] }> };
const members = Array.isArray(holders) ? holders : holders.members;

test("photo identity evidence matches the recorded method", () => {
  for (const [key, photo] of Object.entries(store.photos)) {
    const identity = photo.identity;
    ok(identity.evidence.length > 0, key);
    equal(photo.state, "KY");
    if (identity.method === "bioguide") {
      equal(identity.bioguide, key);
      const member = members.find((row) => row.bioguide === key);
      ok(member, key);
      equal(member?.state, photo.state);
      for (const fec of identity.fecIds ?? []) ok(member?.fecIds.includes(fec), `${key} ${fec}`);
    }
    if (identity.method === "office") deepEqual(identity.officeIds, [key]);
    if (identity.method === "curated") ok((identity.fecIds ?? []).includes(key) || identity.evidence.length > 0, key);
  }
});

test("rejected photo matches are absent from the store", () => {
  const rejected = Object.entries(photoReviews()).filter(([, review]) => review.decision === "reject");
  for (const [id, review] of rejected) {
    const [candidateId, wikidata] = id.split(":");
    const photo = store.photos[candidateId] ?? Object.values(store.photos).find((row) => row.identity.fecIds?.includes(candidateId));
    if (!photo) continue;
    equal(photo.identity.wikidata === wikidata || photo.identity.wikidata === review.wikidata, false);
  }
});
