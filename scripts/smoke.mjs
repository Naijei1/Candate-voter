const base = new URL(process.argv[2] ?? process.env.BASE_URL ?? "http://localhost:3000");
const pages = ["", "states", "states/ky", "states/oh", "races/2026-senate-KY", "candidates/S6KY00286", "news", "ask",
  "compare", "finance", "sign-in", "account", "search", "sources", "officeholders", "local", "local/fayette",
  "api/health", "api/auth/session", "api/news/feed", "api/compare?race=2026-senate-KY"];
for (const page of pages) {
  const url = new URL(base.href.replace(/\/$/, "") + "/" + page);
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30000) });
  console.log(response.status, url.pathname);
  if (response.status !== (page === "api/news/feed" ? 401 : 200)) process.exitCode = 1;
  await response.body?.cancel();
}
