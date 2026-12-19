import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import nextConfig from "../next.config";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { postCorrection } from "../src/lib/corrections";
import { createCorrectionLimits } from "../src/lib/limits/dynamo-limit";
import { isVotingAdvice } from "../src/lib/chat/pipeline";
import { parseCheckId, parseCheckNote } from "../src/lib/content/checks";
import { AWAITING_CONTENT, emptySiteCopy, publishedCopy, readCopyField } from "../src/lib/content/copy";
import { FEATURE_STATUSES, FEATURES } from "../src/lib/content/features";
import { clampCrop, isBrandKey } from "../src/lib/content/media-rules";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { SECTIONS } from "../src/lib/tv/nav";
import { firstSentence } from "../src/lib/site/profiles";
import { buildMetadata } from "../src/lib/seo";
import { normalizeBasePath, withBasePath } from "../src/lib/base-path";
import { isGoatCounterHostname, normalizeGoatCounterPath, sendCityPageview } from "../src/lib/goatcounter";
import React from "react";
import { renderToPipeableStream } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PassThrough } from "node:stream";
import { text } from "node:stream/consumers";

describe("Public access", () => {
  function corrections() {
    const counts = new Map<string, number>(); let now = Date.parse("2026-11-20T23:00:00Z"); let saved = 0; const limits = createCorrectionLimits(process.env, { async send(command) { const key = JSON.stringify(command.input.Key); const hits = (counts.get(key) ?? 0) + 1; counts.set(key, hits); return { Attributes: { hits } }; } });
    return { send(address: string, body: { note?: string; website?: string } = { note: "Please check this." }) {
      return postCorrection(new Request("https://voter.naijei.com/api/corrections", { method: "POST", headers: { "x-forwarded-for": `${address}, 192.0.2.1` }, body: JSON.stringify(body) }), { ...limits, now: () => now, save: async () => { saved++; } });
    }, nextHour() { now += 3_600_000; }, get saved() { return saved; }, counts, };
  }
  test("correction honeypot returns success without counting or storing", async () => {
    const fixture = corrections(); const trap = await fixture.send("203.0.113.1", { website: "spam" }); equal(trap.status, 200); equal(fixture.counts.size, 0); equal(fixture.saved, 0); deepEqual(await trap.json(), await (await fixture.send("203.0.113.1")).json());
  });
  test("corrections accept five notes per IP per hour", async () => {
    const fixture = corrections(); for (let n = 0; n < 5; n++) equal((await fixture.send("203.0.113.1")).status, 200); const limited = await fixture.send("203.0.113.1"); equal(limited.status, 429); deepEqual(await limited.json(), { stored: false, message: "Too many notes. Try again later." });
    equal((await fixture.send("203.0.113.2")).status, 200); fixture.nextHour(); equal((await fixture.send("203.0.113.1")).status, 200);
  });
  test("the shared corrections cap resets at UTC midnight", async () => {
    const fixture = corrections(); for (let n = 1; n <= 200; n++) equal((await fixture.send(`203.0.113.${n}`)).status, 200); equal((await fixture.send("203.0.113.201")).status, 429); equal(fixture.saved, 200); fixture.nextHour(); equal((await fixture.send("203.0.113.201")).status, 200);
  });
  test("correction IP failures allow a request while global failures stop it", async () => {
    const limits = createCorrectionLimits(process.env, { async send() { throw new Error("Unavailable"); } }); const now = Date.parse("2026-11-20T23:00:00Z"); deepEqual(await limits.perIp.take("203.0.113.1", now), { ok: true }); deepEqual(await limits.daily.take("", now), { ok: false, retryAfterSeconds: 3600 });
  });
  test("sitewide security headers coexist with asset caching", async () => {
    const rules = await nextConfig.headers!(); const keys = rules.find(({ source }) => source === "/(.*)")?.headers.map(({ key }) => key);
    for (const key of ["Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "X-Frame-Options", "Content-Security-Policy"]) { assert.ok(keys?.includes(key), key); }
    assert.ok(rules.some(({ source, headers }) => source === "/video/:path*" && headers.some(({ key }) => key === "Cache-Control")));
  });
  test("legacy pages permanently redirect to the Kentucky site", async () => {
    const origin = "https://voter.naijei.com"; const config = { ...nextConfig, basePath: "/voter" };
    for (const [source, destination] of [ ["/states/ky/issues", "/states/ky"], ["/agent", "/sources"], ["/chat?year=2026", "/ask?year=2026"], ["/measures/ky/example", "/measures"] ]) {
      const response = await unstable_getResponseFromNextConfig({ url: `${origin}/voter${source}`, nextConfig: config }); equal(response.status, 308, source); equal(response.headers.get("location"), `${origin}/voter${destination === "/" ? "" : destination}`);
    }
    for (const path of ["/states", "/states/ky", "/states/oh", "/polls", "/measures"]) { const response = await unstable_getResponseFromNextConfig({ url: `${origin}/voter${path}`, nextConfig: config }); equal(response.headers.get("location"), null, path); }
  });
  test("robots and sitemap use canonical Kentucky URLs", () => {
    match(String(robots().sitemap), /^https:\/\/voter\.naijei\.com\//); const urls = sitemap().map(({ url }) => new URL(url)); assert.ok(urls.every(({ origin }) => origin === "https://voter.naijei.com")); assert.ok(urls.some(({ pathname }) => pathname.endsWith("/races/2026-senate-KY/compare")));
    assert.ok(urls.every(({ pathname }) => !/\/(admin|account|api)(?:\/|$)/.test(pathname)));
  });
  test("Ask distinguishes ordinary roster questions from requests for advice", () => {
    for (const question of ["Who can I vote for in Kentucky?", "Who is on my ballot?", "Who is on the ballot?", "Who is running?", "What am I voting for?"]) { equal(isVotingAdvice(question), false, question); }
    for (const question of ["Who should I vote for?", "Should I vote for X?", "Who do I vote for?", "Who is the best candidate?", "Who is the better candidate?", "Who to vote for?", "Which candidate should I pick?", "Which candidate should I support?", "Recommend a candidate."]) { equal(isVotingAdvice(question), true, question); }
  });
});

test("empty site copy stays awaiting content", () => { const copy = emptySiteCopy(); equal(publishedCopy(copy.mission), null); equal(publishedCopy("  "), null); equal(publishedCopy("Approved mission."), "Approved mission."); equal(readCopyField("x".repeat(2001)), null); equal(AWAITING_CONTENT, "Awaiting content"); });
test("brand uploads stay under the slot prefix and crops stay inside the image", () => {
  equal(isBrandKey("logo", "brand/logo/abc.jpg"), true); equal(isBrandKey("logo", "brand/hero/abc.jpg"), false); equal(isBrandKey("hero", "brand/hero/../secret.jpg"), false); deepEqual(clampCrop({ width: 100, height: 80, x: -5, y: 70, size: 40 }), { x: 0, y: 40, size: 40 }); equal(parseCheckId("../etc"), null);
  equal(parseCheckId("2026-senate-KY"), "2026-senate-KY"); equal(parseCheckNote("x".repeat(281)), null);
});
test("correction status moves through the review workflow", async () => {
  const repo = new MemoryVoterRepository(); await repo.saveCorrection({ correctionId: "11111111-1111-1111-1111-111111111111", raceId: "2026-senate-KY", candidateId: null, note: "Wrong party label", createdAt: "2026-11-02T00:00:00.000Z", status: "new", statusLog: [] });
  const updated = await repo.updateCorrectionStatus( "11111111-1111-1111-1111-111111111111", "reviewing", "owner@example.com", "2026-11-02T01:00:00.000Z" ); equal(updated?.status, "reviewing"); deepEqual(updated?.statusLog.map((event) => event.status), ["new", "reviewing"]);
  const fixed = await repo.updateCorrectionStatus( "11111111-1111-1111-1111-111111111111", "fixed", "owner@example.com", "2026-11-02T02:00:00.000Z" ); equal(fixed?.statusLog.at(-1)?.status, "fixed");
});
test("feature registry uses only the four public labels", () => { for (const feature of FEATURES) { equal(FEATURE_STATUSES.includes(feature.status), true, feature.id); } equal(new Set(FEATURES.map((feature) => feature.status)).size > 1, true); });

test("the eight homepage sections keep their order and destinations", () => { deepEqual(SECTIONS.slice(0, 8).map(({ href }) => href), [ "/states", "/ask", "/news", "/finance", "/races", "/compare", "/affects-me", "/videos" ]); assert.ok(SECTIONS.every(({ href }) => String(href) !== "/polls")); });

test("the first sentence preserves periods in abbreviations", () => {
  equal(firstSentence("U.S. Representative, Kentucky. He was elected in 2012."), "U.S. Representative, Kentucky."); equal(firstSentence("Rep. John Smith Jr. succeeded John Smith Sr. in office. He served one term."), "Rep. John Smith Jr. succeeded John Smith Sr. in office.");
});

test("buildMetadata preserves canonical when options.alternates is provided", () => {
  const meta = buildMetadata("Test", "/test", { alternates: { types: { "application/rss+xml": "/feed.xml" } } }); equal(meta.title, "Test"); equal(meta.alternates?.canonical, "/test"); deepEqual(meta.alternates?.types, { "application/rss+xml": "/feed.xml" });
});

test("base path stays empty unless a real prefix is configured", () => {
  equal(normalizeBasePath(undefined), ""); equal(normalizeBasePath("  "), ""); equal(normalizeBasePath("/"), ""); equal(normalizeBasePath("voter"), "/voter"); equal(normalizeBasePath("/voter/"), "/voter"); equal(withBasePath("/openapi.yaml", { NEXT_PUBLIC_BASE_PATH: "/voter" }), "/voter/openapi.yaml");
  equal(withBasePath("/openapi.yaml", {}), "/openapi.yaml");
});
test("the base path applies to corrections", () => { equal(withBasePath("/api/corrections", { NEXT_PUBLIC_BASE_PATH: "/voter" }), "/voter/api/corrections"); });

test("GoatCounter is enabled only on both production hostnames", () => {
  equal(isGoatCounterHostname("voter.naijei.com"), true); equal(isGoatCounterHostname("main.d253xhq1uabld3.amplifyapp.com"), true);
  for (const hostname of [ "", "localhost", "127.0.0.1", "192.168.1.4", "admin.naijei.com", "www.voter.naijei.com", "voter.naijei.com.evil.test", "preview.amplifyapp.com" ]) { equal(isGoatCounterHostname(hostname), false, hostname); }
});
test("GoatCounter paths contain only known labels and placeholders", () => {
  for (const [input, expected] of [ ["/ballot?race=personal#address", "/ballot"], ["/account/jane%40example.com", "/account/:id"], ["/users/5ebf3755-18c4-49de-9b1f-9fcbd149a527", "/users/:id"], ["/alerts/123456789012/settings/reset-token", "/alerts/:id"], ["/map/123%20Main%20Street", "/:unknown"], ["/search/Jane-Doe", "/:unknown"], ["/candidates/public-slug", "/candidates/:id"], ["/races/public-slug/compare/", "/races/:id/compare"], ["/states/ky", "/states/ky"], ["/measures/KY/referendum", "/:unknown"], ["/finance/committees/C00000001", "/finance/committees/:id"], ]) { equal(normalizeGoatCounterPath(input), expected, input); }
});
test("city pageviews send only the sanitized GoatCounter label", (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 })); const path = normalizeGoatCounterPath("/voter/races/private-slug/compare/?search=personal#address", "/voter"); sendCityPageview(path, { location: { hostname: "voter.naijei.com", protocol: "https:" }, navigator: {} });
  equal(fetchMock.mock.callCount(), 1); deepEqual(fetchMock.mock.calls[0].arguments, ["https://admin.naijei.com/api/city", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"path":"/races/:id/compare"}', credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }]);
});
test("city pageviews skip opt-outs, non-HTTPS pages, and non-production hosts", (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 })); const browser = { location: { hostname: "voter.naijei.com", protocol: "https:" }, navigator: {} };
  for (const settings of [ { navigator: { doNotTrack: "1" } }, { doNotTrack: "1" }, { navigator: { globalPrivacyControl: true } }, { location: { ...browser.location, protocol: "http:" } }, { location: { ...browser.location, hostname: "localhost" } } ]) { sendCityPageview("/privacy", { ...browser, ...settings }); }
  equal(fetchMock.mock.callCount(), 0);
});
Object.assign(globalThis, { React });
for (const route of ["", "accessibility", "affects-me", "ask", "ballot", "candidates", "compare", "contact", "finance", "history", "local", "measures", "news", "officeholders", "polls", "privacy", "races", "search", "sources", "states", "terms", "videos", "sign-in",
  "candidates/[candidateId]", "finance/candidates/[candidateId]", "finance/committees/[committeeId]", "local/[county]", "races/[raceId]", "races/[raceId]/compare", "states/[state]", "states/[state]/local-governments"]) {
  test(`public page /${route} renders`, async () => {
    const { default: Page, generateStaticParams } = await import(`../src/app/${route ? route + "/" : ""}page.tsx`);
    const params = generateStaticParams?.()[0] ?? { state: "ky", raceId: "2026-senate-KY" };
    const tree = await Page({ params: Promise.resolve(params), searchParams: Promise.resolve({}) });
    const output = new PassThrough();
    const stream = renderToPipeableStream(React.createElement(AppRouterContext.Provider, { value: {} as AppRouterInstance }, tree), {
      onAllReady() { stream.pipe(output); }, onError(error) { output.destroy(error as Error); }
    });
    const markup = await text(output);
    assert.match(markup, /<(?:h1|h2|main)\b/);
  });
}
