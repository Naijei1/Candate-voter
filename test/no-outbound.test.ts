import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { MarkdownAnswer } from "../src/components/chat";
import { creditNeedsLink } from "../src/app/sources/CreditLink";
import { sourceDirectory } from "../src/lib/view";

Object.assign(globalThis, { React });

type PageProps = { params: Promise<object>; searchParams: Promise<object> };
type PageModule = { default: (props: PageProps) => ReactNode | Promise<ReactNode> };

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object = {}, search: object = {}): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  return html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve(search) }));
}

function files(root: string): string[] {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!/\.(tsx?|jsx?)$/.test(file)) return [];
    return [join(root, file)];
  });
}

function canonHref(href: string): string {
  const text = href.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  try { return decodeURI(text); } catch { return text; }
}

function outboundAnchors(markup: string): string[] {
  return [...markup.matchAll(/<a\b[^>]*\bhref="((?:https?:)?\/\/[^"]*)"/g)].map((row) => canonHref(row[1] ?? ""));
}

test("source files outside /sources have no outbound anchors", () => {
  const hits: string[] = [];
  for (const path of files("src")) {
    const text = readFileSync(path, "utf8");
    const inSources = path.startsWith("src/app/sources/");
    if (!inSources && /target="_blank"/.test(text)) hits.push(`${path}: target=_blank`);
    if (!inSources && /\bExtLink\b/.test(text)) hits.push(`${path}: ExtLink`);
    if (!inSources && /\bCreditLink\b/.test(text)) hits.push(`${path}: CreditLink`);
    if (path !== "src/components/GeoMap.tsx" && /window\.open/.test(text)) hits.push(`${path}: window.open`);
    if (inSources) continue;
    const stripped = text.replace(/<SourceText[\s\S]*?<\/SourceText>/g, "").replace(/sourceHost\([^)]*\)/g, "");
    if (/href\s*=\s*["'{`]https?:/.test(stripped) || /<a\b[^>]*href=["']https?:/.test(stripped)) hits.push(`${path}: external href`);
  }
  deepEqual(hits, []);
});

test("representative pages render no external anchors", async () => {
  const pages: Array<[string, () => Promise<string>]> = [
    ["/", () => page(() => import("../src/app/page"))],
    ["/states", () => page(() => import("../src/app/states/page"))],
    ["/states/ny", () => page(() => import("../src/app/states/[state]/page"), { state: "ny" })],
    ["/states/ky", () => page(() => import("../src/app/states/[state]/page"), { state: "ky" })],
    ["/states/ky/ballot", () => page(() => import("../src/app/states/[state]/ballot/page"), { state: "ky" })],
    ["/races", () => page(() => import("../src/app/races/page"))],
    ["/races/2026-house-NY-25", () => page(() => import("../src/app/races/[raceId]/page"), { raceId: "2026-house-NY-25" })],
    ["/races/2026-senate-KY", () => page(() => import("../src/app/races/[raceId]/page"), { raceId: "2026-senate-KY" })],
    ["/races/2026-house-VT-00", () => page(() => import("../src/app/races/[raceId]/page"), { raceId: "2026-house-VT-00" })],
    ["/candidates", () => page(() => import("../src/app/candidates/page"))],
    ["/candidates/S6KY00286", () => page(() => import("../src/app/candidates/[candidateId]/page"), { candidateId: "S6KY00286" })],
    ["/officeholders", () => page(() => import("../src/app/officeholders/page"))],
    ["/finance", () => page(() => import("../src/app/finance/page"))],
    ["/news", () => page(() => import("../src/app/news/page"))],
    ["/affects-me", () => page(() => import("../src/app/affects-me/page"))],
    ["/local/fayette", () => page(() => import("../src/app/local/[county]/page"), { county: "fayette" })],
    ["/videos", () => page(() => import("../src/app/videos/page"))],
    ["/ask", () => page(() => import("../src/app/ask/page"))],
    ["/compare", () => page(() => import("../src/app/compare/page"))],
    ["/ballot", () => page(() => import("../src/app/ballot/page"))],
    ["/search", () => page(() => import("../src/app/search/page"), {}, { q: "senate" })],
    ["/contact", () => page(() => import("../src/app/contact/page"), {}, { source: "https://www.fec.gov/data/" })],
    ["/privacy", () => page(() => import("../src/app/privacy/page"))],
    ["/terms", () => page(() => import("../src/app/terms/page"))],
    ["/accessibility", () => page(() => import("../src/app/accessibility/page"))],
  ];
  for (const [path, load] of pages) {
    const out = await load();
    deepEqual(outboundAnchors(out), [], path);
    doesNotMatch(out, /target="_blank"/, path);
  }
});

test("Ask citations keep internal links and print external sources as text", () => {
  const sources = [
    { title: "Federal Election Commission", url: "https://www.fec.gov/data/", as_of: "2026-10-26" },
    { title: "Kentucky Senate race", url: "/races/2026-senate-KY", as_of: "2026-10-26" },
  ];
  const out = renderToStaticMarkup(h(MarkdownAnswer, { markdown: "See [FEC filings](https://www.fec.gov/data/) and [the race](/races/2026-senate-KY). [S1] [S2]", sources }));
  match(out, /FEC filings/);
  match(out, /href="\/races\/2026-senate-KY"/);
  doesNotMatch(out, /href="https:\/\/www\.fec\.gov/);
  deepEqual(outboundAnchors(out), []);
});

test("/sources keeps only CC BY and CC BY-SA outbound credits", async () => {
  const { credits } = await sourceDirectory();
  const allowed = new Set(credits.flatMap((row) => creditNeedsLink(row.license) ? [row.licenseUrl, row.url, row.extraUrl].filter((href): href is string => Boolean(href)).map(canonHref) : []));
  const out = await page(() => import("../src/app/sources/page"));
  const hrefs = outboundAnchors(out);
  ok(hrefs.length > 0);
  for (const href of hrefs) ok(allowed.has(href), href);
  match(out, /creativecommons.org\/licenses/);
  equal(hrefs.every((href) => allowed.has(href)), true);
});
