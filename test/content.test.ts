import assert, { deepEqual, equal, match } from "node:assert/strict";
import test, { describe } from "node:test";
import { newsDirectory, newsDirectoryStates, usageLine } from "../src/lib/news/sources";
import { decodeHtmlEntities, parseNewsFeed } from "../src/lib/site/ky";
import { isDistrictPage } from "../src/lib/tv/view";
import { checkFields } from "./harness";

test("every state has six outlets, three liberal and three conservative", () => {
  equal(newsDirectoryStates().length, 50);
  for (const code of newsDirectoryStates()) {
    const directory = newsDirectory(code); assert.ok(directory, code); equal(directory.sources.length, 6, code); deepEqual(directory.mix, { liberal: 3, conservative: 3 }, code); for (const item of directory.sources) { equal(item.rights.fullText, false, `${code} ${item.name}`); equal(item.rights.aiUse, false, `${code} ${item.name}`); }
  }
});
test("Kentucky lists the six directory outlets with lean labels and checked links", () => {
  const ky = newsDirectory("KY"); assert.ok(ky);
  deepEqual( ky.sources.map((item) => [item.name, item.side]), [ ["Kentucky Lantern", "liberal"], ["Forward Kentucky", "liberal"], ["Kentucky Center for Economic Policy", "liberal"], ["Kentucky’s Voice", "conservative"], ["Bluegrass Institute", "conservative"], ["The Family Foundation", "conservative"] ] );
  for (const item of ky.sources) assert.ok(item.site?.startsWith("https://"), item.name); const lantern = ky.sources[0]; deepEqual(lantern.ratings, [{ rater: "MBFC", label: "Liberal" }]); equal(lantern.rights.kind, "ads-permitted-with-limits"); equal(lantern.rights.headlines, true);
  equal(lantern.feed, "https://kentuckylantern.com/feed/"); for (const item of ky.sources.slice(1)) equal(item.feed, null, `${item.name} is link-out only`);
});
test("Kentucky Center for Economic Policy is non-commercial and link only", () => {
  const kcep = newsDirectory("KY")?.sources.find((item) => item.name === "Kentucky Center for Economic Policy"); assert.ok(kcep); equal(kcep.rights.kind, "commercial-prohibited"); equal(kcep.rights.commercialUse, false); equal(kcep.rights.headlines, false); equal(kcep.rights.fullText, false); equal(kcep.rights.aiUse, false);
  equal(kcep.feed, null); match(usageLine(kcep), /^Link only/); match(kcep.termsUrl ?? "", /^https:\/\/kypolicy\.org\//);
});
test("only outlets whose terms allow headlines may have a feed", () => { for (const code of newsDirectoryStates()) { for (const item of newsDirectory(code)?.sources ?? []) { if (item.feed) equal(item.rights.headlines, true, `${code} ${item.name}`); if (!item.rights.headlines) equal(item.feed, null, `${code} ${item.name}`); } } });
describe("Feed parsing", () => {
  const LANTERN = { url: "https://kentuckylantern.com/feed/", name: "Kentucky Lantern" };
  test("decodes decimal, hex and the full set of named HTML entities in plain text", () => {
    equal(decodeHtmlEntities("&#8216; &rsquo; &#x1F5F3; &amp; &CounterClockwiseContourIntegral; &NotEqualTilde;"), "‘ ’ 🗳 & ∳ ≂̸"); equal(decodeHtmlEntities("&#128; &#0; &#xD800; &#99999999; &unknown; &copy"), "€ � � � &unknown; ©"); equal(decodeHtmlEntities("&notin; &notit; &amp;amp;"), "∉ ¬it; &amp;");
  });
  test("RSS reporting selects Kentucky races and candidates, uses published dates, and credits the lead image", () => {
    const rss = "<rss><channel>\n    <item><title>Zach Dembo &amp;#8216;interview&#8217;</title><link>https://kentuckylantern.com/dembo/?x=1&amp;y=2</link>\n      <pubDate>Fri, 20 Nov 2026 02:00:00 GMT</pubDate>\n      <content:encoded><![CDATA[<figure><img src=\"https://kentuckylantern.com/lead.jpg\" class=\"wp-post-image\" /><figcaption>At the podium (Photo by Brian Simms for Kentucky Lantern)</figcaption></figure>]]></content:encoded>\n    </item>\n    <item><title>University policy dispute</title><link>https://kentuckylantern.com/university/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>\n    <item><title>Alaska U.S. Senate race</title><link>https://kentuckylantern.com/alaska/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>\n    <item><title>Elections in Kentucky's 2nd Congressional District</title><link>https://kentuckylantern.com/congress/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>\n    <item><title>Andy Barr</title><link>https://kentuckylantern.com/undated/</link></item>\n  </channel></rss>";
    const [dembo, district, ...others] = parseNewsFeed(rss, LANTERN, "2026-11-22"); deepEqual(dembo.personIds, ["H6KY06184"]); checkFields(dembo, { url: "https://kentuckylantern.com/dembo/?x=1&y=2", title: "Zach Dembo ‘interview’", date: "2026-11-19" }); equal(dembo.image?.credit, "Photo by Brian Simms for Kentucky Lantern");
    deepEqual(district.raceIds, ["2026-house-KY-02"]); equal(district.image, null); deepEqual(others, []);
  });
  test("RSS keeps result headlines tied to a Kentucky federal candidate or race", () => {
    const rss = "<rss><channel>\n    <item><title>Zach Dembo wins the race</title><link>https://kentuckylantern.com/dembo/</link><pubDate>Fri, 20 Nov 2026 17:00:00 GMT</pubDate></item>\n    <item><title>Who won the election in Kentucky's 2nd Congressional District?</title><link>https://kentuckylantern.com/district/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>\n    <item><title>Alaska candidate wins the race</title><link>https://kentuckylantern.com/alaska/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>\n  </channel></rss>";
    const items = parseNewsFeed(rss, LANTERN, "2026-11-22");
    deepEqual(items.map(({ title, personIds, raceIds }) => ({ title, personIds, raceIds })), [ { title: "Zach Dembo wins the race", personIds: ["H6KY06184"], raceIds: ["2026-house-KY-06"] }, { title: "Who won the election in Kentucky's 2nd Congressional District?", personIds: [], raceIds: ["2026-house-KY-02"] } ]);
  });
  test("a House page titled only with a Kentucky county is a district page, not a headline", () => {
    equal(isDistrictPage("Bullitt County"), true); equal(isDistrictPage("  spencer county "), true); equal(isDistrictPage("Guthrie, Judge Executive Summers, Louisville MSD Celebrate Largest Grant Award in Bullitt County History"), false); equal(isDistrictPage("Not A County"), false);
  });
});
