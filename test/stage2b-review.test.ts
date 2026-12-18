import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MatchView, zipInputCode, zipMatch } from "../src/components/tv/client/home/Locate";
import { getZipLookup } from "../src/lib/api/handlers";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { MORE, PRIMARY, sectionOf } from "../src/lib/tv/nav";

(globalThis as { React?: typeof React }).React = React;

test("non-KY ZIP lookup renders returned federal House and Senate race links alongside state page link", () => {
  const match = zipMatch(
    {
      version: 1,
      zip: "43215",
      year: 2026,
      state: "OH",
      districts: [{ district: "03", raceId: "2026-house-OH-03" }],
      senateRaceId: "2026-senate-OH",
      raceIds: ["2026-senate-OH", "2026-house-OH-03"],
      races: [
        {
          raceId: "2026-senate-OH",
          office: "senate",
          cycle: 2026,
          state: "OH",
          district: null,
          title: "U.S. Senate, Ohio",
          jurisdiction: "Ohio",
          sourceUrl: "https://www.fec.gov/data/elections/",
          updatedAt: "2026-10-26T05:00:00.000Z",
        },
        {
          raceId: "2026-house-OH-03",
          office: "house",
          cycle: 2026,
          state: "OH",
          district: "03",
          title: "U.S. House, Ohio District 3",
          jurisdiction: "Ohio District 3",
          sourceUrl: "https://www.fec.gov/data/elections/",
          updatedAt: "2026-10-26T05:00:00.000Z",
        },
      ],
    },
    {},
  );
  assert.ok(match && "outside" in match);
  assert.equal(match.races.length, 2);
  const html = renderToStaticMarkup(React.createElement(MatchView, { match, races: {} }));
  assert.ok(html.includes('href="/races/2026-senate-OH"'));
  assert.ok(html.includes('href="/races/2026-house-OH-03"'));
  assert.ok(html.includes('href="/states/oh"'));
  assert.ok(html.includes("State and county ballots are coming next"));
});

test("zipInputCode accepts 5-digit, whitespace-padded, and ZIP+4 inputs and rejects short codes", () => {
  assert.equal(zipInputCode("40507"), "40507");
  assert.equal(zipInputCode(" 40502-1234 "), "40502");
  assert.equal(zipInputCode("4321"), null);
  assert.equal(zipInputCode("abcde"), null);
});

test("getZipLookup returns 503 when repository fails", async () => {
  const repo = new MemoryVoterRepository();
  repo.listRacesByCycle = async () => {
    throw new Error("storage offline");
  };
  const response = await getZipLookup(
    new Request("https://voter.example/api/v1/lookup/zip?zip=43215&year=2026", {
      headers: { authorization: "Bearer test-key" },
    }),
    {
      env: { CANDATE_API_KEY: "test-key" },
      repository: () => repo,
      lookupZip: async () => ({ state: "OH", districts: ["03"] }),
    },
  );
  assert.equal(response.status, 503);
});

test("every PRIMARY and MORE nav link resolves to a page and sectionOf handles nested /measures", () => {
  assert.equal(PRIMARY.length, 5);
  for (const item of [...PRIMARY, ...MORE]) {
    const slug = item.href.replace(/^\//, "");
    const pagePath = path.join(process.cwd(), "src", "app", slug, "page.tsx");
    assert.ok(fs.existsSync(pagePath), "Missing page for " + item.href);
  }
  assert.equal(sectionOf("/measures"), "measures");
  assert.equal(sectionOf("/measures/ky-amendment-1"), "measures");
});
