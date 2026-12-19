import assert from "node:assert/strict";
import test from "node:test";
import { decodeHtmlEntities } from "../src/lib/site/html-entities";
import { parseNewsFeed } from "../src/lib/site/ky-news";
import { isDistrictPage } from "../src/lib/tv/news";

const LANTERN = { url: "https://kentuckylantern.com/feed/", name: "Kentucky Lantern" };

test("decodes decimal, hex and the full set of named HTML entities in plain text", () => {
  assert.equal(decodeHtmlEntities("&#8216; &rsquo; &#x1F5F3; &amp; &CounterClockwiseContourIntegral; &NotEqualTilde;"), "‘ ’ 🗳 & ∳ ≂̸");
  assert.equal(decodeHtmlEntities("&#128; &#0; &#xD800; &#99999999; &unknown; &copy"), "€ � � � &unknown; ©");
  assert.equal(decodeHtmlEntities("&notin; &notit; &amp;amp;"), "∉ ¬it; &amp;");
});

test("RSS reporting selects Kentucky races and candidates, uses published dates, and credits the lead image", () => {
  const rss = `<rss><channel>
    <item><title>Zach Dembo &amp;#8216;interview&#8217;</title><link>https://kentuckylantern.com/dembo/?x=1&amp;y=2</link>
      <pubDate>Fri, 20 Nov 2026 02:00:00 GMT</pubDate>
      <content:encoded><![CDATA[<figure><img src="https://kentuckylantern.com/lead.jpg" class="wp-post-image" /><figcaption>At the podium (Photo by Brian Simms for Kentucky Lantern)</figcaption></figure>]]></content:encoded>
    </item>
    <item><title>University policy dispute</title><link>https://kentuckylantern.com/university/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>
    <item><title>Alaska U.S. Senate race</title><link>https://kentuckylantern.com/alaska/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>
    <item><title>Elections in Kentucky's 2nd Congressional District</title><link>https://kentuckylantern.com/congress/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>
    <item><title>Andy Barr</title><link>https://kentuckylantern.com/undated/</link></item>
  </channel></rss>`;
  const [dembo, district, ...others] = parseNewsFeed(rss, LANTERN, "2026-11-22");
  assert.deepEqual(dembo.personIds, ["H6KY06184"]);
  assert.equal(dembo.url, "https://kentuckylantern.com/dembo/?x=1&y=2");
  assert.equal(dembo.title, "Zach Dembo ‘interview’");
  assert.equal(dembo.date, "2026-11-19");
  assert.equal(dembo.image?.credit, "Photo by Brian Simms for Kentucky Lantern");
  assert.deepEqual(district.raceIds, ["2026-house-KY-02"]);
  assert.equal(district.image, null);
  assert.deepEqual(others, []);
});

test("RSS keeps result headlines tied to a Kentucky federal candidate or race", () => {
  const rss = `<rss><channel>
    <item><title>Zach Dembo wins the race</title><link>https://kentuckylantern.com/dembo/</link><pubDate>Fri, 20 Nov 2026 17:00:00 GMT</pubDate></item>
    <item><title>Who won the election in Kentucky's 2nd Congressional District?</title><link>https://kentuckylantern.com/district/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>
    <item><title>Alaska candidate wins the race</title><link>https://kentuckylantern.com/alaska/</link><pubDate>Thu, 19 Nov 2026 17:00:00 GMT</pubDate></item>
  </channel></rss>`;
  const items = parseNewsFeed(rss, LANTERN, "2026-11-22");
  assert.deepEqual(items.map(({ title, personIds, raceIds }) => ({ title, personIds, raceIds })), [
    { title: "Zach Dembo wins the race", personIds: ["H6KY06184"], raceIds: ["2026-house-KY-06"] },
    { title: "Who won the election in Kentucky's 2nd Congressional District?", personIds: [], raceIds: ["2026-house-KY-02"] },
  ]);
});

test("a House page titled only with a Kentucky county is a district page, not a headline", () => {
  assert.equal(isDistrictPage("Bullitt County"), true);
  assert.equal(isDistrictPage("  spencer county "), true);
  assert.equal(isDistrictPage("Guthrie, Judge Executive Summers, Louisville MSD Celebrate Largest Grant Award in Bullitt County History"), false);
  assert.equal(isDistrictPage("Not A County"), false);
});
