import { equal, ok } from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { campaignPeople } from "../scripts/photos/fec.mjs";
import { syncFecIds, syncNames } from "../scripts/photos/candidates.mjs";
import { writePortrait, renderPortrait } from "../scripts/photos/image.mjs";
import { syncIncoming } from "../scripts/photos/incoming.mjs";
import { writeReport } from "../scripts/photos/report.mjs";

type Store = { version: 1; photos: Record<string, { name: string; state?: string; src?: string; small?: string; sourceUrl?: string; imageSourceUrl?: string; identity?: { method: string; wikidata?: string; bioguide?: string; evidence?: string[] } }>; aliases: Record<string, string> };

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

function portraitFiles(root: string) {
  const dir = join(root, "public", "photos", "people");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".webp")).sort();
}

test("shared FEC identities keep one Wikidata photo", async () => {
  const root = tempRoot();
  const house = { candidateId: "H4WV01058", fecName: "EVANS, JONATHAN DERRICK", state: "WV", office: "H", district: "01", receipts: 200000, inTotals: true };
  const senate = { candidateId: "S6WV00147", fecName: "EVANS, JONATHAN DERRICK", state: "WV", office: "S", district: "00", receipts: 180000, inTotals: true };
  const store: Store = {
    version: 1,
    photos: { H4WV01058: { ...heldPhoto("H4WV01058", "fec-id", "Q104709895", "Derrick.jpg", "Jonathan Derrick Evans"), state: "WV" } },
    aliases: { S6WV00147: "H4WV01058" },
  };
  writeHeldFiles(root, "H4WV01058");
  const http = await fakeHttp({
    ...legislators(),
    "wbgetentities": { entities: { Q104709895: rawEntity("Q104709895", "Jonathan Derrick Evans", "West Virginia politician", "Derrick.jpg") } },
  }, await portraitBytes());
  await syncFecIds(root, http, store, { campaigns: [house, senate], extras: [] }, { reviews: {}, today: "2026-12-24" });
  equal(store.photos.H4WV01058?.identity?.wikidata, "Q104709895");
  equal(store.aliases.S6WV00147, "H4WV01058");
  equal(store.photos.S6WV00147, undefined);
});

test("held photos stay when two candidates already share a Wikidata item", async () => {
  const root = tempRoot();
  const other = { ...candidate, candidateId: "H6KY00002", fecName: "ROE, RICHARD" };
  const store: Store = {
    version: 1,
    photos: {
      [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg"),
      [other.candidateId]: heldPhoto(other.candidateId, "fec-id", "Q100", "Old.jpg", "Richard Roe"),
    },
    aliases: {},
  };
  const http = await fakeHttp({
    ...legislators(),
    "wbgetentities": { entities: { Q100: rawEntity("Q100", "Jane Doe", "Kentucky politician", "Old.jpg") } },
  }, await portraitBytes());
  const result = await syncFecIds(root, http, store, { campaigns: [candidate, other], extras: [] }, { reviews: {}, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.identity?.wikidata, "Q100");
  equal(store.photos[other.candidateId]?.identity?.wikidata, "Q100");
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === candidate.candidateId && row.reason === "another candidate claims this Wikidata item"), true);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === other.candidateId && row.reason === "another candidate claims this Wikidata item"), true);
});

test("a partial ids run leaves another candidate photo untouched", async () => {
  const root = tempRoot();
  const house = { candidateId: "H4WV01058", fecName: "EVANS, JONATHAN DERRICK", state: "WV", office: "H", district: "01", receipts: 200000, inTotals: true };
  const senate = { candidateId: "S6WV00147", fecName: "EVANS, JONATHAN DERRICK", state: "WV", office: "S", district: "00", receipts: 180000, inTotals: true };
  const other = { ...candidate, candidateId: "H6KY00009", fecName: "ROE, RICHARD" };
  const store: Store = {
    version: 1,
    photos: { H4WV01058: { ...heldPhoto("H4WV01058", "fec-id", "Q104709895", "Derrick.jpg", "Jonathan Derrick Evans"), state: "WV" } },
    aliases: { S6WV00147: "H4WV01058" },
  };
  writeHeldFiles(root, "H4WV01058");
  const http = await fakeHttp({
    ...legislators(),
    "query.wikidata.org": { results: { bindings: [] } },
  }, await portraitBytes());
  await syncFecIds(root, http, store, { campaigns: [house, senate, other], extras: [] }, { reviews: {}, ids: new Set([other.candidateId]), today: "2026-12-24" });
  equal(store.photos.H4WV01058?.identity?.wikidata, "Q104709895");
  equal(store.aliases.S6WV00147, "H4WV01058");
  equal(existsSync(join(root, "public", "photos", "people", "H4WV01058-old.webp")), true);
});

test("an approved replacement deletes the previous portrait files", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "commons.wikimedia.org": commonsPayload("File:New.jpg"),
  }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:New.jpg", reason: "better crop", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncFecIds(root, http, store, { campaigns: [candidate], extras: [] }, { reviews, ids: new Set([candidate.candidateId]), today: "2026-12-24" });
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), false);
  equal(existsSync(join(root, "public", "photos", "people", "sm", `${candidate.candidateId}-old.webp`)), false);
  const kept = new Set([store.photos[candidate.candidateId]?.src, store.photos[candidate.candidateId]?.small].filter(Boolean).map((href) => String(href).replace("/photos/people/", "")));
  equal(portraitFiles(root).every((file) => kept.has(file)), true);
});

test("an approved replacement updates an aliased held record", async () => {
  const root = tempRoot();
  const alias = "S6KY00001";
  writeHeldFiles(root, candidate.candidateId);
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: { [alias]: candidate.candidateId } };
  const senate = { ...candidate, candidateId: alias, office: "S", district: "00" };
  const http = await fakeHttp({
    ...legislators(),
    "commons.wikimedia.org": commonsPayload("File:New.jpg"),
  }, await portraitBytes());
  const reviews = { [`${alias}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:New.jpg", reason: "better file", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  await syncFecIds(root, http, store, { campaigns: [senate], extras: [] }, { reviews, ids: new Set([alias]), today: "2026-12-24" });
  equal(store.photos[alias], undefined);
  equal(store.aliases[alias], candidate.candidateId);
  ok(String(store.photos[candidate.candidateId]?.sourceUrl).includes("New.jpg"));
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), false);
  const kept = new Set([store.photos[candidate.candidateId]?.src, store.photos[candidate.candidateId]?.small].filter(Boolean).map((href) => String(href).replace("/photos/people/", "")));
  equal(portraitFiles(root).every((file) => kept.has(file)), true);
});

test("an approved crop replacement leaves no orphan files", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "commons.wikimedia.org": commonsPayload("File:Old.jpg"),
  }, await portraitBytes());
  const crop = { left: 0, top: 0, width: 320, height: 400 };
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:Old.jpg", reason: "manual crop", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24", crop } };
  await syncFecIds(root, http, store, { campaigns: [candidate], extras: [] }, { reviews, ids: new Set([candidate.candidateId]), today: "2026-12-24" });
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), false);
  ok(String(store.photos[candidate.candidateId]?.small).includes("-c0-0-320-400"));
  const kept = new Set([store.photos[candidate.candidateId]?.src, store.photos[candidate.candidateId]?.small].filter(Boolean).map((href) => String(href).replace("/photos/people/", "")));
  equal(portraitFiles(root).every((file) => kept.has(file)), true);
});

test("an approved restricted license stays unpublished", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "query.wikidata.org": { results: { bindings: [{ fec: { value: candidate.candidateId }, item: { value: "http://www.wikidata.org/entity/Q100" }, image: { value: "Jane.jpg" } }] } },
    "commons.wikimedia.org": commonsPayload("File:Jane.jpg", "CC BY-NC 4.0"),
  }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:Jane.jpg", reason: "same person", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  const result = await syncFecIds(root, http, store, { campaigns: [candidate], extras: [] }, { reviews, ids: new Set([candidate.candidateId]), today: "2026-12-24" });
  equal(store.photos[candidate.candidateId], undefined);
  equal(result.queued.some((row: { reason: string }) => row.reason === "restricted"), true);
});

test("a pinned approved replacement is not queued again", async () => {
  const root = tempRoot();
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "reviewed", "Q100", "New.jpg") }, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "wbgetentities": { entities: { Q100: rawEntity("Q100", "Jane Doe", "Kentucky politician", "Old.jpg") } },
  }, await portraitBytes());
  const reviews = { [`${candidate.candidateId}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:New.jpg", reason: "better file", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  const result = await syncFecIds(root, http, store, { campaigns: [candidate], extras: [] }, { reviews, ids: new Set([candidate.candidateId]), today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.sourceUrl, "https://commons.wikimedia.org/wiki/File:New.jpg");
  equal(result.queued.some((row: { reason: string }) => row.reason === "wikidata image changed"), false);
});

test("a new name claim leaves a held fec-id photo in place", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const other = { ...candidate, candidateId: "H6KY00002", fecName: "DOE, JANE" };
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    "wbgetentities": { entities: { Q100: rawEntity("Q100", "Jane Doe", "Kentucky politician", "Old.jpg"), Q200: rawEntity("Q200", "Jane Doe", "Kentucky politician", "Jane.jpg") } },
    "wbsearchentities": { search: [{ id: "Q100", label: "Jane Doe", match: { type: "label" } }] },
    "commons.wikimedia.org": commonsPayload("File:Jane.jpg"),
  }, await portraitBytes());
  const result = await syncNames(root, http, store, { campaigns: [candidate, other] }, { reviews: {}, stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.identity?.wikidata, "Q100");
  equal(store.photos[other.candidateId], undefined);
  equal(store.aliases[other.candidateId], undefined);
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), true);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === other.candidateId && row.reason === "another candidate claims this Wikidata item"), true);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === candidate.candidateId && row.reason === "another candidate claims this Wikidata item"), false);
});

test("a partial names ids run does not alias a namesake onto another portrait", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const other = { ...candidate, candidateId: "H6KY00002", fecName: "DOE, JANE" };
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q100", label: "Jane Doe", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q100: rawEntity("Q100", "Jane Doe", "Kentucky politician", "Old.jpg") } },
    "commons.wikimedia.org": commonsPayload("File:Old.jpg"),
  }, await portraitBytes());
  const result = await syncNames(root, http, store, { campaigns: [candidate, other] }, { reviews: {}, ids: new Set([other.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.identity?.wikidata, "Q100");
  equal(store.aliases[other.candidateId], undefined);
  equal(store.photos[other.candidateId], undefined);
  equal(existsSync(join(root, "public", "photos", "people", `${candidate.candidateId}-old.webp`)), true);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === other.candidateId && row.reason === "another candidate claims this Wikidata item"), true);
});

test("two exact FEC IDs with different name forms alias to one photo", async () => {
  const root = tempRoot();
  const house = { candidateId: "H4WV01058", fecName: "EVANS, JONATHAN DERRICK", state: "WV", office: "H", district: "01", receipts: 200000, inTotals: true };
  const senate = { candidateId: "S6WV00147", fecName: "EVANS, DERRICK", state: "WV", office: "S", district: "00", receipts: 180000, inTotals: true };
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "query.wikidata.org": {
      results: {
        bindings: [
          { fec: { value: "H4WV01058" }, item: { value: "http://www.wikidata.org/entity/Q104709895" }, image: { value: "Derrick.jpg" } },
          { fec: { value: "S6WV00147" }, item: { value: "http://www.wikidata.org/entity/Q104709895" }, image: { value: "Derrick.jpg" } },
        ],
      },
    },
    "commons.wikimedia.org": commonsPayload("File:Derrick.jpg"),
  }, await portraitBytes());
  await syncFecIds(root, http, store, { campaigns: [house, senate], extras: [] }, { reviews: {}, today: "2026-12-24" });
  const owner = store.photos.H4WV01058 ? "H4WV01058" : "S6WV00147";
  const alias = owner === "H4WV01058" ? "S6WV00147" : "H4WV01058";
  equal(store.photos[owner]?.identity?.wikidata, "Q104709895");
  equal(store.aliases[alias], owner);
  equal(store.photos[alias], undefined);
});

test("an approved candidate resolves a Wikidata claim conflict", async () => {
  const root = tempRoot();
  writeHeldFiles(root, candidate.candidateId);
  const other = { ...candidate, candidateId: "H6KY00002", fecName: "DOE, JANE" };
  const store: Store = { version: 1, photos: { [candidate.candidateId]: heldPhoto(candidate.candidateId, "fec-id", "Q100", "Old.jpg") }, aliases: {} };
  const http = await fakeHttp({
    "wbgetentities": { entities: { Q100: rawEntity("Q100", "Jane Doe", "Kentucky politician", "Old.jpg") } },
    "wbsearchentities": { search: [{ id: "Q100", label: "Jane Doe", match: { type: "label" } }] },
    "commons.wikimedia.org": commonsPayload("File:Old.jpg"),
  }, await portraitBytes());
  const reviews = { [`${other.candidateId}:Q100`]: { decision: "approve", wikidata: "Q100", file: "File:Old.jpg", reason: "same person", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-24" } };
  const result = await syncNames(root, http, store, { campaigns: [candidate, other] }, { reviews, stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos[candidate.candidateId]?.identity?.wikidata, "Q100");
  equal(store.aliases[other.candidateId], candidate.candidateId);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === other.candidateId && row.reason === "another candidate claims this Wikidata item"), false);
});

test("a names-stage file match does not alias onto a bioguide portrait", async () => {
  const root = tempRoot();
  const other = { ...candidate, candidateId: "H6KY00002", fecName: "DOE, JANE" };
  const store: Store = {
    version: 1,
    photos: {
      A000001: {
        name: "Jane Doe",
        state: "KY",
        src: "/photos/people/A000001-old.webp",
        small: "/photos/people/sm/A000001-old.webp",
        sourceUrl: "https://commons.wikimedia.org/wiki/File:Member.jpg",
        imageSourceUrl: "https://upload.wikimedia.org/Member.jpg",
        identity: { method: "bioguide", bioguide: "A000001", evidence: ["bioguide:A000001"] },
      },
    },
    aliases: {},
  };
  writeHeldFiles(root, "A000001");
  const http = await fakeHttp({
    "wbsearchentities": { search: [{ id: "Q200", label: "Jane Doe", match: { type: "label" } }] },
    "wbgetentities": { entities: { Q200: rawEntity("Q200", "Jane Doe", "Kentucky politician", "Member.jpg") } },
    "commons.wikimedia.org": commonsPayload("File:Member.jpg"),
  }, await portraitBytes());
  const result = await syncNames(root, http, store, { campaigns: [other] }, { reviews: {}, ids: new Set([other.candidateId]), stateQids: { KY: "Q1603" }, today: "2026-12-24" });
  equal(store.photos.A000001?.identity?.method, "bioguide");
  equal(store.aliases[other.candidateId], undefined);
  equal(store.photos[other.candidateId], undefined);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === other.candidateId && row.reason === "another candidate claims this Wikidata item"), true);
});

test("same surname and state do not alias different Wikidata items that share an image", async () => {
  const root = tempRoot();
  const jane = { candidateId: "H6TX00001", fecName: "SMITH, JANE", state: "TX", office: "H", district: "01", receipts: 200000, inTotals: true };
  const john = { candidateId: "H6TX00002", fecName: "SMITH, JOHN", state: "TX", office: "H", district: "02", receipts: 180000, inTotals: true };
  const store: Store = { version: 1, photos: {}, aliases: {} };
  const http = await fakeHttp({
    ...legislators(),
    "query.wikidata.org": {
      results: {
        bindings: [
          { fec: { value: "H6TX00001" }, item: { value: "http://www.wikidata.org/entity/Q100" }, image: { value: "Shared.jpg" } },
          { fec: { value: "H6TX00002" }, item: { value: "http://www.wikidata.org/entity/Q200" }, image: { value: "Shared.jpg" } },
        ],
      },
    },
    "commons.wikimedia.org": commonsPayload("File:Shared.jpg"),
  }, await portraitBytes());
  const result = await syncFecIds(root, http, store, { campaigns: [jane, john], extras: [] }, { reviews: {}, today: "2026-12-24" });
  const owner = store.photos.H6TX00001 ? "H6TX00001" : "H6TX00002";
  const other = owner === "H6TX00001" ? "H6TX00002" : "H6TX00001";
  equal(Boolean(store.photos[owner]), true);
  equal(store.aliases[other], undefined);
  equal(store.photos[other], undefined);
  equal(result.queued.some((row: { candidateId: string; reason: string }) => row.candidateId === other && row.reason === "another candidate claims this Wikidata item"), true);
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
