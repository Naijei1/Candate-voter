const origin = process.argv[2] ?? "https://voter.naijei.com";
const pages = ["/", "/states", "/races", "/candidates", "/compare", "/finance", "/news", "/local", "/officeholders", "/search", "/ballot", "/ask", "/affects-me"];

function visible(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
}

function allowed(page, text) {
  if (page === "/officeholders" && /Kentucky officeholders|statewide officers in Kentucky/i.test(text)) return false;
  if (page === "/news" && /Kentucky Lantern|Forward Kentucky|Kentucky Center|Kentucky/.test(text)) return true;
  if (page === "/sources") return true;
  if (/Kentucky Party/.test(text)) return true;
  if (/href="\/states\/ky"|href="\/races\/2026-senate-KY"|value="KY"|Zoom into Kentucky|Kentucky<\/(a|option|span|li|button|p)/.test(text)) return true;
  return false;
}

let failed = 0;
for (const path of pages) {
  const response = await fetch(new URL(path, origin), { headers: { "user-agent": "candate-voter-check" } });
  if (!response.ok) {
    process.stderr.write(`${path}: HTTP ${response.status}\n`);
    failed += 1;
    continue;
  }
  const html = visible(await response.text());
  if (path === "/officeholders" && /Kentucky officeholders|statewide officers in Kentucky/.test(html)) {
    process.stderr.write(`${path}: Kentucky officeholders callout\n`);
    failed += 1;
  }
  const hits = [...html.matchAll(/Kentucky/g)];
  for (const hit of hits) {
    const slice = html.slice(Math.max(0, hit.index - 80), hit.index + 80);
    if (!allowed(path, slice) && !/states\/ky|Kentucky<\/option>|>Kentucky</.test(slice)) {
      process.stderr.write(`${path}: ${slice.replace(/\s+/g, " ").trim()}\n`);
      failed += 1;
    }
  }
}
if (failed) {
  process.stderr.write(`${failed} Kentucky mentions need a reason.\n`);
  process.exit(1);
}
process.stdout.write("National pages keep Kentucky only as one of 50 states.\n");
