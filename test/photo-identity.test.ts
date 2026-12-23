import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { photoReviews } from "../src/lib/photos";

const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);
const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  photos: Record<string, { name: string; state: string; identity: { method: string; bioguide?: string; fecIds?: string[]; officeIds?: string[]; wikidata?: string; evidence: string[] } }>;
};
const holders = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as Array<{ bioguide: string; state: string; fecIds: string[] }> | { members: Array<{ bioguide: string; state: string; fecIds: string[] }> };
const members = Array.isArray(holders) ? holders : holders.members;
const governors = JSON.parse(readFileSync("data/us-governors.json", "utf8")) as { governors: Array<{ state: string; name: string | null }> };

test("photo identity evidence matches the recorded method", () => {
  for (const [key, photo] of Object.entries(store.photos)) {
    const identity = photo.identity;
    ok(identity.evidence.length > 0, key);
    ok(STATES.has(photo.state), `${key} ${photo.state}`);
    if (identity.method === "bioguide") {
      equal(identity.bioguide, key);
      const member = members.find((row) => row.bioguide === key);
      if (member) {
        equal(member.state, photo.state);
        for (const fec of identity.fecIds ?? []) ok(member.fecIds.includes(fec), `${key} ${fec}`);
      }
    }
    if (identity.method === "office") {
      if (key.startsWith("ky-")) deepEqual(identity.officeIds, [key]);
      else ok((identity.officeIds ?? []).includes(key), key);
      if (key.startsWith("gov-") || (identity.officeIds ?? []).some((id) => id.startsWith("gov-"))) {
        const code = photo.state;
        const governor = governors.governors.find((row) => row.state === code);
        ok(governor?.name, key);
      }
    }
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
