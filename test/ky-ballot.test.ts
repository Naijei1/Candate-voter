import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { KY_BALLOT_SOURCES, kyBallot, kyBallotSeed, kyPerson } from "../src/lib/site/ky-ballot";
import { kentuckyEasternPollsClosed, kentuckyPollsClosed, kentuckyResultsPhase } from "../src/lib/site/ky-results";
import { careerTimeline, linkLabel, profileFor } from "../src/lib/site/profiles";
import { matchScore, portraitFor, stanceIssues, stancesFor } from "../src/lib/site/stances";
import { kyStatewide } from "../src/lib/site/ky-statewide";

test("Kentucky November ballot matches the Secretary of State filing list", () => {
  const senate = kyBallot("2026-senate-KY");
  assert.ok(senate);
  assert.deepEqual(
    senate.people.map((person) => person.name),
    ["Andy Barr", "Charles Booker", "Christopher Campbell", "Thomas Michael Murphy"],
  );
  assert.equal(senate.people.find((person) => person.name === "Thomas Michael Murphy")?.role, "write-in");
  assert.equal(senate.people.some((person) => /Morris|McConnell|McGrath/.test(person.name)), false);

  const counts = ["01", "02", "03", "04", "05", "06"].map((district) => kyBallot(`2026-house-KY-${district}`)?.people.length);
  assert.deepEqual(counts, [2, 3, 2, 4, 5, 5]);
  assert.equal(kyPerson("H6KY01110")?.person.holdsOffice, true);
  assert.equal(kyPerson("S6KY00286")?.person.holdsOffice, false);
  assert.equal(kyPerson("H2KY04121"), null);
  assert.equal(kyBallot("2026-house-KY-04")?.note?.includes("Thomas Massie"), true);
  assert.equal(kyPerson("H6KY04213")?.person.name, "Jeremy Todd");
  assert.ok(KY_BALLOT_SOURCES[0].url.includes("web.sos.ky.gov"));
  assert.ok(KY_BALLOT_SOURCES[1].url.includes("clerk.house.gov"));

  const header = readFileSync("src/components/SiteHeader.tsx", "utf8");
  const footer = readFileSync("src/components/SiteFooter.tsx", "utf8");
  const home = readFileSync("src/app/page.tsx", "utf8");
  const signIn = readFileSync("src/components/site/SignInForm.tsx", "utf8");
  assert.equal(header.includes("/about"), false);
  assert.equal(footer.includes("/about"), false);
  assert.equal(home.includes("founder"), false);
  assert.equal(existsSync("src/app/about/page.tsx"), false);
  assert.match(signIn, /googleUrl/);
  assert.match(signIn, /Continue with Google/);
});

test("the November seed covers every federal race and does not add primary losers", () => {
  const seed = kyBallotSeed();
  assert.equal(seed.races.length, 7);
  assert.equal(seed.candidates.length, 25);
  assert.equal(seed.candidates.some((candidate) => candidate.displayName === "Nate Morris"), false);
  assert.equal(seed.candidates.filter((candidate) => candidate.raceId === "2026-house-KY-01").length, 2);
  const page = readFileSync("src/app/races/[raceId]/page.tsx", "utf8");
  // v12: race pages read the ballot through raceView and link the certified results page in the footer.
  assert.match(page, /raceView\(/);
  assert.match(page, /race\.people\.map/);
  // v13: the official results link sits in the election status line that race pages render.
  // v14: once the election is over the status line becomes a one-line note that keeps the same link.
  assert.match(page, /<ElectionNote raceId=\{race\.raceId\} \/>/);
  const status = readFileSync("src/components/tv/Status.tsx", "utf8");
  assert.match(status, /See official results/);
  assert.match(status, /export function ElectionNote[\s\S]*<ElectionStatus raceId=\{raceId\} \/>[\s\S]*See official results/);
  assert.match(readFileSync("src/app/states/[state]/page.tsx", "utf8"), /See official results/);
  const script = readFileSync("scripts/seed-ky-ballot.ts", "utf8");
  assert.match(script, /AWS_REGION=us-east-1 CANDATE_TABLE_NAME=candate-voter npm run seed:ky/);
});

test("only sourced stances count, and missing candidates are not enough info", () => {
  const issueIds = new Set(stanceIssues().map((issue) => issue.id));
  assert.deepEqual(
    stanceIssues().map((issue) => issue.id),
    ["cost", "health", "data", "immigration", "debt"],
  );
  const covered = ["S6KY00286", "S6KY00385", "S6KY00377", "H6KY01110", "H6KY01169", "H8KY02031", "H6KY02068", "H2KY03206", "H6KY03223", "H6KY04171", "H6KY04189", "H0KY05015", "H6KY05152", "H6KY05202", "H2KY05136", "H6KY06192", "H6KY06184", "H6KY06234", "H6KY06242", "H6KY06283"];
  for (const id of covered) {
    const rows = stancesFor(id);
    assert.ok(rows.length > 0 && rows.length <= 4, id);
    assert.ok(rows.every((row) => row.sourceUrl.startsWith("https://") && /^\d{4}-\d{2}-\d{2}$/.test(row.sourceDate) && issueIds.has(row.issueId)), id);
  }
  for (const id of ["sos-ky-2026-murphy", "H8KY02106", "H6KY04205", "sos-ky-2026-peter-williams", "H2KY05185"]) {
    assert.equal(stancesFor(id).length, 0, id);
    assert.equal(matchScore(id, ["health"]).enough, false);
  }
  assert.equal(stancesFor("S6KY00385").some((row) => /socialist/i.test(row.text)), false);
  assert.equal(stancesFor("H2KY04121").length, 0);
  for (const id of ["S6KY00286", "H6KY01110", "H8KY02031", "H2KY03206", "H0KY05015"]) {
    assert.equal(existsSync(`public${portraitFor(id)?.src}`), true, id);
  }
  assert.equal(portraitFor("H6KY01169")?.license, "CC0");
  assert.match(portraitFor("H6KY01169")?.sourceUrl ?? "", /^https:\/\/commons\.wikimedia\.org\//);
  assert.equal(portraitFor("H6KY02068")?.credit, "Photo: campaign website");
  assert.equal(portraitFor("S6KY00377"), null);
  assert.match(portraitFor("S6KY00385")?.sourceUrl ?? "", /^https:\/\/commons\.wikimedia\.org\//);
  assert.equal(profileFor("H6KY01169").website?.url, "https://williamsforky.com");
  assert.equal(linkLabel(profileFor("H6KY01110").website!), "Official site");
  assert.equal(profileFor("H8KY02106").votes.length, 0);
  assert.equal(profileFor("H6KY01110").votes[0]?.vote, "Yea");
  assert.equal(profileFor("H6KY06184").website, null);
});

test("Kentucky profile records cite verified results and a common House roll-call list", () => {
  const barr = profileFor("S6KY00286");
  const booker = profileFor("S6KY00385");
  const primary = booker.results.find((result) => result.year === 2020 && result.election === "Primary");
  assert.equal(primary?.outcome, "Lost");
  assert.equal(primary?.votes, 231888);
  assert.equal(primary?.totalVotes, 544062);
  assert.ok(careerTimeline(booker).some((row) => row.startYear === 2020 && row.text.startsWith("Lost")));
  assert.ok(barr.education.some((row) => row.sourceUrl.startsWith("https://barr.house.gov/")));
  assert.ok(barr.social.some((row) => row.kind === "office"));
  assert.ok(barr.social.some((row) => row.kind === "campaign"));

  assert.equal(barr.votes.length, 10);
  assert.deepEqual([...new Set(barr.votes.map((vote) => vote.date.slice(0, 4)))], ["2026", "2025"]);
  for (const id of ["H6KY01110", "H8KY02031", "H2KY03206", "H0KY05015"]) {
    assert.deepEqual(profileFor(id).votes.map((vote) => vote.sourceUrl), barr.votes.map((vote) => vote.sourceUrl));
  }
  assert.ok(barr.votes.every((vote) => vote.title && vote.sourceDate && /\/roll\d+\.xml$/.test(vote.sourceUrl)));
});

test("statewide portraits have reusable files, thumbnails and source credits", () => {
  for (const person of kyStatewide().officers) {
    assert.ok(person.photo?.sourceUrl.startsWith("https://commons.wikimedia.org/"), person.name);
    assert.ok(person.photo?.credit && person.photo.license, person.name);
    assert.ok(existsSync(`public${person.photo?.src}`), person.name);
    assert.ok(existsSync(`public/photos/ky/sm/${person.id}.webp`), person.name);
  }
});

test("Kentucky results stay closed until 6 p.m. Central", () => {
  assert.equal(kentuckyPollsClosed(new Date("2026-11-03T22:59:00Z")), false);
  assert.equal(kentuckyPollsClosed(new Date("2026-11-03T23:30:00Z")), false);
  assert.equal(kentuckyPollsClosed(new Date("2026-11-04T00:00:00Z")), true);
  assert.equal(kentuckyEasternPollsClosed(new Date("2026-11-03T22:59:00Z")), false);
  assert.equal(kentuckyResultsPhase(new Date("2026-11-03T23:28:00Z")), "partial");
  assert.equal(kentuckyResultsPhase(new Date("2026-11-04T00:00:00Z")), "closed");
});
