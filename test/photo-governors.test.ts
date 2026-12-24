import { equal, ok } from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { syncGovernors } from "../scripts/photos/governors.mjs";
import { fileKey, reviewFor } from "../scripts/photos/reviews.mjs";
import { renderPortrait } from "../scripts/photos/image.mjs";

const governor = { state: "NY", name: "Kathy Hochul", stateName: "New York", sources: [{ url: "https://www.nga.org/governors/new-york/" }] };
type GovStore = { version: 1; photos: Record<string, { name: string; identity: { wikidata?: string | null; method: string } }>; aliases: Record<string, string> };

async function portraitBytes() {
  return sharp({ create: { width: 320, height: 400, channels: 3, background: "#345" } }).jpeg().toBuffer();
}

function commonsPayload(title: string, license = "CC BY-SA 4.0") {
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
              LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" },
            },
          }],
        },
      },
    },
  };
}

function sparql(image: string | null, id = "Q45956", label = "Kathy Hochul") {
  return {
    results: {
      bindings: [{
        iso: { value: "US-NY" },
        gov: { value: `http://www.wikidata.org/entity/${id}` },
        govLabel: { value: label },
        ...(image ? { image: { value: image } } : {}),
      }],
    },
  };
}

function wikiPage(title: string, image: string, wikidata: string, description: string) {
  return { query: { pages: { "1": { title, description, pageprops: { page_image_free: image, wikibase_item: wikidata } } } } };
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

test("fileKey normalizes File titles and percent-encoded Commons URLs", () => {
  const want = "kathy hochul, november 2017.jpeg";
  equal(fileKey("File:Kathy Hochul, November 2017.jpeg"), want);
  equal(fileKey("Kathy_Hochul,_November_2017.jpeg"), want);
  equal(fileKey("https://commons.wikimedia.org/wiki/File:Kathy_Hochul,_November_2017.jpeg"), want);
  equal(fileKey("https://commons.wikimedia.org/wiki/File%3AKathy_Hochul%2C_November_2017.jpeg"), want);
  equal(fileKey("http://commons.wikimedia.org/wiki/Special:FilePath/Kathy_Hochul,_November_2017.jpeg"), want);
  equal(fileKey("http://commons.wikimedia.org/wiki/Special%3AFilePath%2FKathy_Hochul%2C_November_2017.jpeg"), want);
  equal(fileKey("http://commons.wikimedia.org/wiki/Special%3AFilePath/Kathy_Hochul,_November_2017.jpeg"), want);
  const reviews = { "gov-NY:kathy hochul, november 2017.jpeg": { decision: "reject", file: "File:Kathy Hochul, November 2017.jpeg", reason: "no", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  equal(reviewFor(reviews, "gov-NY", "Q45956", "https://commons.wikimedia.org/wiki/File%3AKathy_Hochul%2C_November_2017.jpeg")?.decision, "reject");
  equal(reviewFor(reviews, "gov-NY", "Q45956", "http://commons.wikimedia.org/wiki/Special:FilePath/Kathy_Hochul,_November_2017.jpeg")?.decision, "reject");
  const approved = { "gov-NY:kathy hochul, november 2017.jpeg": { decision: "approve", file: "File:Kathy Hochul, November 2017.jpeg", reason: "ok", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  equal(reviewFor(approved, "gov-NY", "Q45956", "http://commons.wikimedia.org/wiki/Special:FilePath/Kathy_Hochul,_November_2017.jpeg")?.decision, "approve");
});

test("file-keyed reviews match Wikidata Special:FilePath images", async () => {
  const bytes = await portraitBytes();
  const image = "http://commons.wikimedia.org/wiki/Special:FilePath/Rejected.jpg";
  const http = await fakeHttp({
    "query.wikidata.org": sparql(image),
    "commons.wikimedia.org": commonsPayload("File:Rejected.jpg"),
  }, bytes);
  const store: GovStore = { version: 1, photos: {}, aliases: {} };
  const reviews = { "gov-NY:rejected.jpg": { decision: "reject", file: "File:Rejected.jpg", reason: "wrong person", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  const rejected = await syncGovernors(process.cwd(), http, store, [governor], { reviews, dryRun: true, today: "2026-12-23" });
  equal(store.photos["gov-NY"], undefined);
  equal(rejected.queued.length, 0);
  const approvedHttp = await fakeHttp({
    "query.wikidata.org": sparql("http://commons.wikimedia.org/wiki/Special:FilePath/Approved.jpg"),
    "commons.wikimedia.org": commonsPayload("File:Approved.jpg", "Public domain"),
  }, bytes);
  const approvedStore: GovStore = { version: 1, photos: {}, aliases: {} };
  const approvedReviews = { "gov-NY:approved.jpg": { decision: "approve", file: "File:Approved.jpg", reason: "ok", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  await syncGovernors(process.cwd(), approvedHttp, approvedStore, [governor], { reviews: approvedReviews, dryRun: true, today: "2026-12-23" });
  equal(approvedStore.photos["gov-NY"]?.name, "Kathy Hochul");
  equal(approvedStore.photos["gov-NY"]?.identity.method, "reviewed");
});

test("rejected fallback photos stay rejected when the seat record is absent", async () => {
  const bytes = await portraitBytes();
  const http = await fakeHttp({
    "query.wikidata.org": sparql(null),
    "titles=Kathy%20Hochul": wikiPage("Kathy Hochul", "Rejected.jpg", "Q45956", "Governor of New York"),
    "commons.wikimedia.org": commonsPayload("File:Rejected.jpg"),
  }, bytes);
  const store: GovStore = { version: 1, photos: {}, aliases: {} };
  const reviews = { "gov-NY:rejected.jpg": { decision: "reject", file: "File:Rejected.jpg", reason: "wrong person", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  const result = await syncGovernors(process.cwd(), http, store, [governor], { reviews, dryRun: true, today: "2026-12-23" });
  equal(store.photos["gov-NY"], undefined);
  equal(result.queued.length, 0);
});

test("partial takedown deletes the rejected unlocked portrait files", async () => {
  const root = mkdtempSync(join(tmpdir(), "photo-gov-"));
  mkdirSync(join(root, "public", "photos", "people", "sm"), { recursive: true });
  writeFileSync(join(root, "public", "photos", "people", "gov-NY-old.webp"), "full");
  writeFileSync(join(root, "public", "photos", "people", "sm", "gov-NY-old.webp"), "small");
  const store = {
    version: 1,
    photos: {
      "gov-NY": {
        name: "Kathy Hochul",
        src: "/photos/people/gov-NY-old.webp",
        small: "/photos/people/sm/gov-NY-old.webp",
        sourceUrl: "https://commons.wikimedia.org/wiki/File%3ARejected.jpg",
        imageSourceUrl: "https://upload.wikimedia.org/Rejected.jpg",
      },
    },
    aliases: {},
  };
  const http = await fakeHttp({ "query.wikidata.org": sparql("File:Rejected.jpg") }, await portraitBytes());
  const reviews = { "gov-NY:rejected.jpg": { decision: "reject", file: "File:Rejected.jpg", reason: "takedown", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  await syncGovernors(root, http, store, [governor], { reviews, ids: new Set(["gov-NY"]), today: "2026-12-23" });
  equal(store.photos["gov-NY"], undefined);
  equal(existsSync(join(root, "public", "photos", "people", "gov-NY-old.webp")), false);
  equal(existsSync(join(root, "public", "photos", "people", "sm", "gov-NY-old.webp")), false);
});

test("an approved file is not replaced by a Wikipedia fallback", async () => {
  const bytes = await portraitBytes();
  const http = await fakeHttp({
    "query.wikidata.org": sparql("File:Approved.jpg"),
    "commons.wikimedia.org": { query: { pages: { "1": { title: "File:Approved.jpg" } } } },
    "titles=Kathy%20Hochul": wikiPage("Kathy Hochul", "Fallback.jpg", "Q45956", "Governor of New York"),
  }, bytes);
  const store: GovStore = { version: 1, photos: {}, aliases: {} };
  const reviews = { "gov-NY:approved.jpg": { decision: "approve", file: "File:Approved.jpg", reason: "ok", evidence: [], reviewedBy: "desk", reviewedOn: "2026-12-23" } };
  const result = await syncGovernors(process.cwd(), http, store, [governor], { reviews, dryRun: true, today: "2026-12-23" });
  equal(store.photos["gov-NY"], undefined);
  ok(result.gaps.some((row) => row.reason === "approved file unavailable" || row.reason === "Commons file metadata missing"));
});

test("a new governor replaces the previous seat record", async () => {
  const bytes = await portraitBytes();
  const http = await fakeHttp({
    "query.wikidata.org": sparql("File:NewGov.jpg", "Q999", "Casey Quinn"),
    "commons.wikimedia.org": commonsPayload("File:NewGov.jpg", "Public domain"),
  }, bytes);
  const store = {
    version: 1,
    photos: {
      "gov-NY": {
        name: "Kathy Hochul",
        state: "NY",
        src: "/photos/people/gov-NY-old.webp",
        small: "/photos/people/sm/gov-NY-old.webp",
        sourceUrl: "https://commons.wikimedia.org/wiki/File%3AOld.jpg",
        identity: { method: "office", officeIds: ["gov-NY"], wikidata: "Q45956", evidence: ["gov-NY"] },
      },
    },
    aliases: {},
  };
  const next = { ...governor, name: "Casey Quinn" };
  const result = await syncGovernors(process.cwd(), http, store, [next], { reviews: {}, dryRun: true, today: "2026-12-23" });
  equal(result.queued.length, 0);
  equal(store.photos["gov-NY"].name, "Casey Quinn");
  equal(store.photos["gov-NY"].identity.wikidata, "Q999");
  equal(store.photos["gov-NY"].identity.method, "office");
});

test("governor wiki lookup rethrows maxlag and offline errors", async () => {
  const http = await fakeHttp({
    "query.wikidata.org": sparql(null),
    "wikipedia.org": new Error("maxlag https://en.wikipedia.org/w/api.php"),
  }, await portraitBytes());
  let thrown = "";
  try {
    await syncGovernors(process.cwd(), http, { version: 1, photos: {}, aliases: {} }, [governor], { reviews: {}, dryRun: true });
  } catch (error) {
    thrown = String(error);
  }
  ok(thrown.includes("maxlag"));
});

test("manual crop boxes must stay inside the image and keep a 4:5 portrait", async () => {
  const wide = await sharp({ create: { width: 500, height: 400, channels: 3, background: "#123" } }).jpeg().toBuffer();
  equal(await renderPortrait(wide, "gov-NY", 72, { left: 0, top: 0, width: 600, height: 400 } as never), null);
  const rendered = await renderPortrait(wide, "gov-NY", 72, { left: 10, top: 0, width: 400, height: 400 } as never, true);
  ok(rendered);
  equal(rendered.crop.width / rendered.crop.height, 0.8);
  ok(rendered.small?.includes("-c"));
  const other = await renderPortrait(wide, "gov-NY", 72, { left: 20, top: 0, width: 400, height: 400 } as never, true);
  ok(other);
  equal(rendered.small === other.small, false);
  const meta = await sharp(rendered.smallBuf).metadata();
  equal(meta.width, 160);
  equal(meta.height, 200);
});
