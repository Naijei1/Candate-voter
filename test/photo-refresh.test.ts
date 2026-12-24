import { equal, ok } from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { campaignPeople } from "../scripts/photos/fec.mjs";
import { syncFecIds, syncNames } from "../scripts/photos/candidates.mjs";
import { writePortrait, renderPortrait } from "../scripts/photos/image.mjs";
import { syncIncoming } from "../scripts/photos/incoming.mjs";
import { writeReport } from "../scripts/photos/report.mjs";

type Store = { version: 1; photos: Record<string, { name: string; sourceUrl?: string; identity?: { method: string; wikidata?: string } }>; aliases: Record<string, string> };

const candidate = { candidateId: "H6KY00001", fecName: "DOE, JANE", state: "KY", office: "H", district: "01", receipts: 200000, inTotals: true };
const seat = { state: "KY", office: "house", district: 1, senateClass: null, name: "Jane Doe", party: "Independent", bioguide: null, kind: "new", status: "unofficial" };

async function portraitBytes() {
  return sharp({ create: { width: 320, height: 400, channels: 3, background: "#345" } }).jpeg().toBuffer();
}

function commonsPayload(title: string, license = "Public domain") {
  return {
    query: {
      pages: {
        "1": {
          title,
          imageinfo: [{
            thumburl: `https://upload.wikimedia.org/${encodeURIComponent(title)}.jpg`,
            url: `https://upload.wikimedia.org/${encodeURIComponent(title)}.jpg`,
            thumbwidth: 320,
            thumbheight: 400,
            extmetadata: {
              Artist: { value: "Jane Doe" },
              LicenseShortName: { value: license },
            },
          }],
        },
      },
    },
  };
}

function rawEntity(id: string, label: string, description: string, image: string | null, politician = true) {
  return {
    id,
    labels: { en: { value: label } },
    aliases: { en: [] },
    descriptions: { en: { value: description } },
    claims: {
      P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } } }],
      P106: politician ? [{ mainsnak: { datavalue: { value: { id: "Q82955" } } } }] : [],
      P18: image ? [{ mainsnak: { datavalue: { value: image } } }] : [],
      P569: [{ mainsnak: { datavalue: { value: { time: "+1970-01-01T00:00:00Z" } } } }],
    },
  };
}

function heldPhoto(key: string, method: string, wikidata: string, file: string, name = "Jane Doe") {
  return {
    name,
    state: "KY",
    src: `/photos/people/${key}-old.webp`,
    small: `/photos/people/sm/${key}-old.webp`,
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${file}`,
    imageSourceUrl: `https://upload.wikimedia.org/${file}`,
    identity: { method, wikidata, fecIds: [candidate.candidateId], evidence: [wikidata] },
  };
}

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), "photo-refresh-"));
  mkdirSync(join(root, "data"), { recursive: true });
  mkdirSync(join(root, "public", "photos", "people", "sm"), { recursive: true });
  writeFileSync(join(root, "data", "state-names.json"), readFileSync("data/state-names.json"));
  return root;
}

function writeHeldFiles(root: string, key: string) {
  writeFileSync(join(root, "public", "photos", "people", `${key}-old.webp`), "full");
  writeFileSync(join(root, "public", "photos", "people", "sm", `${key}-old.webp`), "small");
}

async function fakeHttp(routes: Record<string, unknown>, bytes: Buffer) {
  return {
    async json(url: string) {
      const hit = Object.entries(routes).find(([part]) => url.includes(part));
      if (!hit) throw new Error(`offline cache miss ${url}`);
      const value = hit[1];
      if (value instanceof Error) throw value;
      return value;
    },
    async buffer(url: string) {
      if (url.includes("upload.wikimedia.org")) return bytes;
      throw new Error(`offline cache miss ${url}`);
    },
  };
}

function legislators() {
  return { "legislators-current.json": [], "legislators-historical.json": [] };
}

test("takedown removes an existing fec-id photo and its unlocked files", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({ ...legislators() }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "reject", wikidata: "Q100", file: "Old.jpg", reason: "takedown", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncFecIds(root, http, store, { campaigns: [candidate], extras: [] }, { reviews, ids: new Set([candidate.candidateId]), today: "2026-12-24" });
  equal(store.photos[candidate.candidateId], undefined);
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), false);
  equal(existsSync(join(root, "public", "photos", "people", "sm", `${candidate.candidateId}-old.webp`)), false);
});

test("takedown removes an existing name-state-role photo and its unlocked files", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "name-state-role", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({}, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "reject", wikidata: "Q100", file: "Old.jpg", reason: "takedown", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncNames(root, http, store, { campaigns: [candidate] }, { reviews, ids: new Set([candidate.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId], undefined);
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), false);
});

test("takedown removes an existing incoming photo and its unlocked files", async () => {
  const root = tempRoot();
  const key = "inc120-KY-house-01";
  writeHeldFiles(root, key);
  const store: Store = { version: 1, photos: { [key]: heldPhoto(key, "name-state-role", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({}, await portraitBytes());
  const reviews = { [`${key}:Q100`]: { decision: "reject", wikidata: "Q100", file: "Old.jpg", reason: "takedown", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncIncoming(root, http, store, { campaigns: [] }, { reviews, seats: [seat], ids: new Set([key]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[key], undefined);
  equal(existsSync(join(root, "public", "photos", "people", `${key}-old.webp`)), false);
});

test("incoming --ids accepts a matching FEC ID", async () => {
  const root = tempRoot();
  const key = "inc120-KY-house-01";
  writeHeldFiles(root, candidate.candidateId);
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: { [key]: candidate.candidateId } };
  const http = await fakeHttp({}, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "reject", wikidata: "Q100", file: "Old.jpg", reason: "takedown", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncIncoming(root, http, store, { campaigns: [candidate] }, { reviews, seats: [seat], ids: new Set([candidate.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId], undefined);
});

test("an approved replacement file updates a held record", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "commons.wikimedia.org": commonsPayload("File:New.jpg"),
  }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:New.jpg", reason: "better crop", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncFecIds(root, http, store, { campaigns: [candidate], extras: [] }, { reviews, ids: new Set([candidate.candidateId]), today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.identity?.method, "reviewed");
  ok(String(store.photos[candidate.candidateId]?.sourceUrl).includes("New.jpg"));
});

test("a changed Wikidata image stays pinned and is queued", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "name-state-role", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    "wbgetentities": { entities: { Q100: rawEntity("Q100", "Jane Doe", "Kentucky politician", "New.jpg") } },
  }, await portraitBytes());
  const result = await syncNames(root, http, store, { campaigns: [candidate] }, { reviews: {}, ids: new Set([candidate.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.sourceUrl, "https://commons.wikimedia.org/wiki/File:Old.jpg");
  equal(result.queued.some((row: { reason: string }) => row.reason === "wikidata image changed"), true);
});

test("an approve decision accepts a queued name match", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q200", label: "Jane Doe", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q200: rawEntity("Q200", "Jane Doe", "American author", "Jane.jpg", false) } },
    "commons.wikimedia.org": commonsPayload("File:Jane.jpg"),
  }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q200`]: { decision: "approve", wikidata: "Q200", file: "File:Jane.jpg", reason: "same person", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncNames(root, http, store, { campaigns: [candidate] }, { reviews, ids: new Set([candidate.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.identity?.wikidata, "Q200");
  equal(store.photos[candidate.candidateId]?.identity?.method, "reviewed");
});

test("rejecting a namesake resolves an ambiguous match", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q201", label: "Jane Doe", match: { type: "label" } }, { id: "Q202", label: "Jane Doe", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q201: rawEntity("Q201", "Jane Doe", "Kentucky politician", "Right.jpg"), Q202: rawEntity("Q202", "Jane Doe", "Kentucky politician", "Wrong.jpg") } },
    "commons.wikimedia.org": commonsPayload("File:Right.jpg"),
  }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q202`]: { decision: "reject", wikidata: "Q202", file: "Wrong.jpg", reason: "namesake", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  const result = await syncNames(root, http, store, { campaigns: [candidate] }, { reviews, ids: new Set([candidate.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(result.queued.length, 0);
  equal(store.photos[candidate.candidateId]?.identity?.wikidata, "Q201");
});

test("incoming sync replaces a photo when the seat winner changes", async () => {
  const root = tempRoot();
  const key = "inc120-KY-house-01";
  const store: Store = { version: 1, photos: { [key]: heldPhoto(key, "name-state-role", "Q100", "Old.jpg", "Jane Doe") }, aliases: {} };
  const next = { ...seat, name: "Casey Quinn" };
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q300", label: "Casey Quinn", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q300: rawEntity("Q300", "Casey Quinn", "Kentucky politician", "Casey.jpg") } },
    "commons.wikimedia.org": commonsPayload("File:Casey.jpg"),
  }, await portraitBytes());
  await syncIncoming(root, http, store, { campaigns: [] }, { reviews: {}, seats: [next], ids: new Set([key]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[key]?.name, "Casey Quinn");
  equal(store.photos[key]?.identity?.wikidata, "Q300");
});

test("two candidates cannot keep the same Wikidata photo", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const other = { ...candidate, candidateId: "H6KY00002", fecName: "DOE, JANE" };
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q500", label: "Jane Doe", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q500: rawEntity("Q500", "Jane Doe", "Kentucky politician", "Jane.jpg") } },
    "commons.wikimedia.org": commonsPayload("File:Jane.jpg"),
  }, await portraitBytes());
  const result = await syncNames(root, http, store, { campaigns: [candidate, other] }, { reviews: {}, stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId], undefined);
  equal(store.photos[other.candidateId], undefined);
  equal(result.queued.filter((row: { reason: string }) => row.reason === "another candidate claims this Wikidata item").length >= 2, true);
});

test("a corrected crop writes a different portrait file", async () => {
  const root = tempRoot();
  const wide = await sharp({ create: { width: 500, height: 400, channels: 3, background: "#123" } }).jpeg().toBuffer();
  const first = await renderPortrait(wide, "gov-NY", 72, { left: 10, top: 0, width: 320, height: 400 } as never, true);
  const second = await renderPortrait(wide, "gov-NY", 72, { left: 40, top: 0, width: 320, height: 400 } as never, true);
  ok(first && second);
  writePortrait(root, first);
  writePortrait(root, second);
  equal(existsSync(join(root, "public", first!.small!)), true);
  equal(existsSync(join(root, "public", second!.small!)), true);
  equal(first!.small === second!.small, false);
});

test("review reports escape Wikidata evidence", () => {
  const root = tempRoot();
  mkdirSync(join(root, "data"), { recursive: true });
  writeReport(root, {
    photos: {
      H6KY00001: {
        name: "Jane Doe",
        state: "KY",
        small: "/photos/people/sm/x.webp",
        license: "Public domain",
        credit: "Jane",
        identity: { method: "name-state-role", evidence: ["<script>alert(1)</script>"] },
      },
    },
    aliases: {},
  }, { members: [], former: [], governors: [], campaigns: [], incoming: [] }, [], [], { writeQueue: false });
  const html = readFileSync(join(root, ".cache", "photo-sync", "review.html"), "utf8");
  equal(html.includes("<script>alert(1)</script>"), false);
  equal(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), true);
});

test("incumbent coverage uses committed officeholder FEC IDs when the cache is empty", () => {
  const rows = campaignPeople(process.cwd(), []);
  equal(rows.some((row: { incumbent: boolean }) => row.incumbent), true);
});

test("incoming sync clears a stale seat alias when the winner changes", async () => {
  const root = tempRoot();
  const key = "inc120-KY-house-01";
  const store: Store = { version: 1, photos: { H6KY00001: heldPhoto("H6KY00001", "fec-id", "Q100", "Old.jpg", "Jane Doe") }, aliases: { [key]: "H6KY00001" } };
  const next = { ...seat, name: "Casey Quinn" };
  const http = await fakeHttp({
    "wbsearchentities": { search: [] },
  }, await portraitBytes());
  await syncIncoming(root, http, store, { campaigns: [] }, { reviews: {}, seats: [next], ids: new Set([key]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.aliases[key], undefined);
  equal(store.photos.H6KY00001?.name, "Jane Doe");
});

test("incoming sync honors an approve for a queued license", async () => {
  const root = tempRoot();
  const key = "inc120-KY-house-01";
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q400", label: "Jane Doe", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q400: rawEntity("Q400", "Jane Doe", "Kentucky politician", "Jane.jpg") } },
    "commons.wikimedia.org": commonsPayload("File:Jane.jpg", "Copyrighted free use"),
  }, await portraitBytes());
  const reviews = { [`${key}:Q400`]: { decision: "approve", wikidata: "Q400", file: "File:Jane.jpg", reason: "ok", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncIncoming(root, http, store, { campaigns: [] }, { reviews, seats: [seat], ids: new Set([key]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[key]?.identity?.method, "reviewed");
});
