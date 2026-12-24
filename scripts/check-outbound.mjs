const origin = process.argv[2] ?? "https://voter.naijei.com";
const pages = [
  "/",
  "/states",
  "/states/ny",
  "/states/ky",
  "/states/vt",
  "/races",
  "/races/2026-house-NY-25",
  "/races/2026-senate-OH",
  "/races/2026-house-VT-00",
  "/races/2026-senate-KY",
  "/races/2026-house-KY-01",
  "/candidates",
  "/candidates/S6KY00286",
  "/officeholders",
  "/finance",
  "/finance/committees/C00467571",
  "/news",
  "/affects-me",
  "/sources",
  "/local/fayette",
  "/videos",
  "/ask",
  "/compare",
  "/ballot",
  "/search",
  "/contact",
  "/privacy",
  "/terms",
  "/accessibility",
];

function outbound(html) {
  return [...html.matchAll(/<a\b[^>]*\bhref="((?:https?:)?\/\/[^"]*)"/g)].map((row) => row[1]);
}

function newTabs(html) {
  return [...html.matchAll(/\btarget=(["'])_blank\1/g)].map((row) => row[0]);
}

function creditHost(href) {
  try {
    const host = new URL(href.replace(/&amp;/g, "&"), origin).hostname.replace(/^www\./, "");
    return host === "creativecommons.org" || host === "commons.wikimedia.org";
  } catch {
    return false;
  }
}

let failed = 0;
for (const path of pages) {
  const response = await fetch(new URL(path, origin), { headers: { "user-agent": "candate-voter-outbound" } });
  if (!response.ok) {
    process.stderr.write(`${path}: HTTP ${response.status}\n`);
    failed += 1;
    continue;
  }
  const markup = await response.text();
  const hrefs = outbound(markup);
  const blanks = newTabs(markup);
  process.stdout.write(`${path}: ${hrefs.length} outbound, ${blanks.length} new-tab\n`);
  if (path !== "/sources" && (hrefs.length || blanks.length)) {
    process.stderr.write(`${path}: ${[...hrefs, ...blanks].join(" ")}\n`);
    failed += 1;
  }
  if (path === "/sources") {
    const stray = hrefs.filter((href) => !creditHost(href));
    if (stray.length) {
      process.stderr.write(`${path}: ${stray.join(" ")}\n`);
      failed += 1;
    }
  }
}
process.exit(failed ? 1 : 0);
