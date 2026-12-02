import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { leanRatings, newsDirectory, newsDirectoryStates, rightsKind, sourceForFeed, usageLine } from "../src/lib/news/sources";
import { feedLean } from "../src/lib/tv/news";

test("every state has six outlets, three liberal and three conservative", () => {
  assert.equal(newsDirectoryStates().length, 50);
  for (const code of newsDirectoryStates()) {
    const directory = newsDirectory(code);
    assert.ok(directory, code);
    assert.equal(directory.sources.length, 6, code);
    assert.deepEqual(directory.mix, { liberal: 3, conservative: 3 }, code);
    for (const item of directory.sources) {
      assert.equal(item.rights.fullText, false, `${code} ${item.name}`);
      assert.equal(item.rights.aiUse, false, `${code} ${item.name}`);
    }
  }
});

test("Kentucky lists the six directory outlets with lean labels and checked links", () => {
  const ky = newsDirectory("KY");
  assert.ok(ky);
  assert.deepEqual(
    ky.sources.map((item) => [item.name, item.side]),
    [
      ["Kentucky Lantern", "liberal"],
      ["Forward Kentucky", "liberal"],
      ["Kentucky Center for Economic Policy", "liberal"],
      ["Kentucky’s Voice", "conservative"],
      ["Bluegrass Institute", "conservative"],
      ["The Family Foundation", "conservative"],
    ],
  );
  for (const item of ky.sources) assert.ok(item.site?.startsWith("https://"), item.name);
  const lantern = ky.sources[0];
  assert.deepEqual(lantern.ratings, [{ rater: "MBFC", label: "Liberal" }]);
  assert.equal(lantern.rights.kind, "ads-permitted-with-limits");
  assert.equal(lantern.rights.headlines, true);
  assert.equal(lantern.feed, "https://kentuckylantern.com/feed/");
  for (const item of ky.sources.slice(1)) assert.equal(item.feed, null, `${item.name} is link-out only`);
});

test("Kentucky Center for Economic Policy is non-commercial and link only", () => {
  const kcep = newsDirectory("KY")?.sources.find((item) => item.name === "Kentucky Center for Economic Policy");
  assert.ok(kcep);
  assert.equal(kcep.rights.kind, "commercial-prohibited");
  assert.equal(kcep.rights.commercialUse, false);
  assert.equal(kcep.rights.headlines, false);
  assert.equal(kcep.rights.fullText, false);
  assert.equal(kcep.rights.aiUse, false);
  assert.equal(kcep.feed, null);
  assert.match(usageLine(kcep), /^Link only/);
  assert.match(kcep.termsUrl ?? "", /^https:\/\/kypolicy\.org\//);
  // The site never fetches its pages or feed.
  for (const file of ["src/lib/site/ky-news.ts", "src/lib/tv/news.ts", "data/ky-news-snapshot.json"]) {
    assert.equal(readFileSync(file, "utf8").includes("kypolicy.org"), false, file);
  }
});

test("only outlets whose terms allow headlines may have a feed", () => {
  for (const code of newsDirectoryStates()) {
    for (const item of newsDirectory(code)?.sources ?? []) {
      if (item.feed) assert.equal(item.rights.headlines, true, `${code} ${item.name}`);
      if (!item.rights.headlines) assert.equal(item.feed, null, `${code} ${item.name}`);
    }
  }
  // Every outlet feed the site reads is in the directory with headline rights.
  const reader = readFileSync("src/lib/site/ky-news.ts", "utf8");
  const feeds = [...reader.matchAll(/url: "(https:\/\/[^"]+)"/g)].map(([, url]) => url).filter((url) => !/\.house\.gov|\.senate\.gov/.test(url));
  assert.ok(feeds.length > 0);
  for (const url of feeds) assert.equal(sourceForFeed(url)?.rights.headlines, true, url);
});

test("lean labels parse their rater and fall back to the outlet's own perspective", () => {
  assert.deepEqual(leanRatings("Liberal-leaning (MBFC); Center (AllSides)"), [
    { rater: "MBFC", label: "Liberal-leaning" },
    { rater: "AllSides", label: "Center" },
  ]);
  assert.deepEqual(leanRatings("Conservative-leaning perspective"), [{ rater: null, label: "Conservative-leaning perspective" }]);
  assert.equal(rightsKind("Commercial use prohibited by public terms"), "commercial-prohibited");
  assert.equal(rightsKind("OTHER: item-specific grant"), "other");
  assert.deepEqual(feedLean({ sourceUrl: "https://kentuckylantern.com/feed/" }), { side: "liberal", label: "Liberal (MBFC)" });
  assert.deepEqual(feedLean({ sourceUrl: "https://guthrie.house.gov/news/rss.aspx" }), { side: "official", label: "Official statement" });
});

test("the AI tool never reads the news directory, and the news page keeps the balance visible", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
  for (const file of [...walk("src/lib/chat"), ...walk("src/lib/compare"), ...walk("src/app/api")]) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /lib\/news\/sources|state-news-sources/, file);
  }
  // Model prompts never carry outlet stories; the records-only notes answer lists headlines and links.
  for (const file of ["src/lib/chat/converse.ts", "src/lib/chat/prompt.ts", "src/lib/chat/tools.ts", "src/lib/compare/evidence.ts", "src/lib/compare/summarize.ts"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /ky-news|tv\/news/, file);
  }
  const page = readFileSync("src/app/news/page.tsx", "utf8");
  const directory = readFileSync("src/components/tv/NewsSources.tsx", "utf8");
  assert.match(page, /<NewsSources /);
  assert.match(directory, /directory\.mix\.liberal/);
  assert.match(directory, /directory\.mix\.conservative/);
  assert.match(directory, /Lean key/);
  assert.match(directory, /MBFC/);
  assert.match(directory, /AllSides/);
});
