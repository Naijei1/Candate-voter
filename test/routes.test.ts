import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server"; import assert, { deepEqual, equal, match } from "node:assert/strict";
import { PassThrough } from "node:stream"; import { text } from "node:stream/consumers"; import test from "node:test"; import React from "react";
import { renderToPipeableStream } from "react-dom/server"; import nextConfig from "../next.config"; import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap"; import { SECTIONS } from "../src/lib/model"; import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";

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

test("the eight homepage sections keep their order and destinations", () => { deepEqual(SECTIONS.slice(0, 8).map(({ href }) => href), [ "/states", "/ask", "/news", "/finance", "/races", "/compare", "/affects-me", "/videos" ]); assert.ok(SECTIONS.every(({ href }) => String(href) !== "/polls")); });
Object.assign(globalThis, { React });
const headings = {
  "": "THE VOTE", accessibility: "Accessibility", "affects-me": "What affects you", ask: "AI Tool", ballot: "My races",
  candidates: "Candidates", compare: "Compare", contact: "Contact", finance: "Finances", local: "Local races",
  news: "News", officeholders: "Officeholders", privacy: "Privacy", races: "Races to Watch",
  search: "Search", sources: "Sources", states: "Explore by state", terms: "Terms", videos: "Podcast", "sign-in": "Sign in",
  "candidates/[candidateId]": "Andy Barr", "finance/candidates/[candidateId]": "Who gives to", "finance/committees/[committeeId]": "Who gives to",
  "local/[county]": "County, Kentucky", "races/[raceId]": "U.S. Senate", "races/[raceId]/compare": "Compare Barr and Booker",
  "states/[state]": "All Kentucky races"
};
for (const [route, expected] of Object.entries(headings)) test(`public page /${route} renders`, async () => {
    const { default: Page, generateStaticParams } = await import(`../src/app/${route ? route + "/" : ""}page.tsx`);
    const params = route === "states/[state]" ? { state: "ky" } : generateStaticParams?.()[0] ?? { state: "ky", raceId: "2026-senate-KY" };
    const tree = await Page({ params: Promise.resolve(params), searchParams: Promise.resolve({}) });
    const output = new PassThrough();
    const stream = renderToPipeableStream(tree, {
      onAllReady() { stream.pipe(output); }, onError(error) { output.destroy(error as Error); }
    });
    const markup = await text(output);
    const heading = markup.match(/<h[12]\b[^>]*>(.*?)<\/h[12]>/)?.[1].replace(/<[^>]+>/g, "");
    assert.ok(heading?.includes(expected), `Expected ${expected} in ${heading}`);
  });

for (const [from, to] of Object.entries({"/polls":"/news","/measures":"/states/ky","/media":"/news","/states/ky/local-governments":"/states/ky?view=local#local","/admin":"/","/history":"/officeholders","/states/go?state=OH&to=local":"/states/oh#local","/ballot?county=Marshall":"/states/ky/ballot?county=Marshall","/ballot?change=1":"/states/ky/ballot?change=1"}))
  test("permanent redirect " + from, async () => {
    const response = await middleware(new NextRequest("https://example.org" + from));
    equal(response.status, 308);
    equal(response.headers.get("location"), "https://example.org" + to);
  });
