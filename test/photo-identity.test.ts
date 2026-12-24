import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { photoReviews, sameOfficeName } from "../src/lib/photos";

const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);
const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  photos: Record<string, { name: string; state: string; identity: { method: string; bioguide?: string; fecIds?: string[]; officeIds?: string[]; wikidata?: string; evidence: string[] } }>;
  aliases: Record<string, string>;
};
const holders = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as Array<{ bioguide: string; state: string; fecIds: string[] }> | { members: Array<{ bioguide: string; state: string; fecIds: string[] }> };
const members = Array.isArray(holders) ? holders : holders.members;
const governors = JSON.parse(readFileSync("data/us-governors.json", "utf8")) as { governors: Array<{ state: string; name: string | null }> };
const campaigns = JSON.parse(readFileSync("data/us-fec-totals.json", "utf8")) as { campaigns: Array<{ candidateId: string; state: string }> };
const campaignById = new Map(campaigns.campaigns.map((row) => [row.candidateId, row]));
const currentIds = new Set(members.map((row) => row.bioguide));
const FEC_ID = /^[HSP][0-9][A-Z]{2}[0-9]{5}$/;

test("photo identity evidence matches the recorded method", () => {
  const former: string[] = [];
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
      } else {
        former.push(key);
        ok(identity.evidence.includes(`bioguide:${key}`), key);
        ok(/^[A-Z][0-9]{6}$/.test(identity.bioguide ?? ""), key);
        const fecIds = identity.fecIds ?? [];
        for (const id of fecIds) {
          ok(FEC_ID.test(id), `${key} ${id}`);
          equal(id.slice(2, 4), photo.state, `${key} ${id}`);
          const campaign = campaignById.get(id);
          if (!campaign) continue;
          equal(campaign.state, photo.state, `${key} ${id}`);
        }
        if (fecIds.length > 0) ok(fecIds.some((id) => store.aliases[id] === key), `${key} fec`);
        equal(currentIds.has(key), false, key);
      }
    }
    if (identity.method === "office" || identity.method === "reviewed") {
      if (key.startsWith("ky-") || key.startsWith("gov-")) deepStrictEqual(identity.officeIds, [key]);
      else ok((identity.officeIds ?? []).includes(key), key);
      if (key.startsWith("gov-") || (identity.officeIds ?? []).some((id) => id.startsWith("gov-"))) {
        const code = photo.state;
        const governor = governors.governors.find((row) => row.state === code);
        ok(governor?.name, key);
      }
    }
    if (identity.method === "curated") ok((identity.fecIds ?? []).includes(key) || identity.evidence.length > 0, key);
    if (identity.method === "fec-id" || identity.method === "name-state-role") {
      ok(identity.wikidata, key);
      ok(identity.evidence.some((item) => item.includes(identity.wikidata ?? "")), key);
      const fecIds = identity.fecIds ?? [];
      if (FEC_ID.test(key)) ok(fecIds.includes(key) || fecIds.length === 0, key);
      for (const id of fecIds) {
        ok(FEC_ID.test(id), `${key} ${id}`);
        equal(id.slice(2, 4), photo.state, `${key} ${id}`);
        const campaign = campaignById.get(id);
        if (campaign) equal(campaign.state, photo.state, `${key} ${id}`);
      }
    }
  }
  ok(former.length > 0);
  for (const key of Object.keys(store.photos)) {
    const photo = store.photos[key];
    if (photo.identity.method === "bioguide") ok(currentIds.has(key) || former.includes(key), key);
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

test("governor name comparison uses stored and current names", () => {
  const fixtures = [
    { stored: "Jordan Hale", current: "Jordan Hale", match: true },
    { stored: "Jordan Hale", current: "Casey Quinn", match: false },
    { stored: "  Jordan   Hale ", current: "jordan hale", match: true },
  ];
  for (const row of fixtures) equal(sameOfficeName(row.stored, row.current), row.match);
});
