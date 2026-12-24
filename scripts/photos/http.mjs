import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BACKOFF = [5000, 10000, 20000, 40000];

export function contactAgent(contact = process.env.PHOTO_SYNC_CONTACT) {
  if (!contact) throw new Error("PHOTO_SYNC_CONTACT is unset");
  return `THE VOTE photo sync/1.0 (https://voter.naijei.com; ${contact})`;
}

export function retryAfterMs(header, now = Date.now()) {
  if (header == null || header === "") return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(String(header));
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - now);
}

function hostGap(host) {
  return /(^|\.)wikidata\.org$|(^|\.)wikimedia\.org$|(^|\.)wikipedia\.org$/.test(host) ? 1000 : 250;
}

function cacheKey(url) {
  return createHash("sha256").update(url).digest("hex");
}

function mediawikiError(url, buf) {
  if (!/(^|\.)wikidata\.org$|(^|\.)wikimedia\.org$|(^|\.)wikipedia\.org$/.test(new URL(url).hostname)) return null;
  const text = buf.toString("utf8").trim();
  if (!text.startsWith("{")) return null;
  try {
    const data = JSON.parse(text);
    return data?.error ? { code: data.error.code ?? "error", lag: Number(data.error.lag) || 0 } : null;
  } catch {
    return null;
  }
}

export async function retryWiki(work, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
  let attempt = 0;
  while (true) {
    try {
      return await work();
    } catch (error) {
      if (!String(error).includes("maxlag") || attempt >= BACKOFF.length) throw error;
      await sleep(BACKOFF[attempt]);
      attempt += 1;
    }
  }
}

export function createHttp(options = {}) {
  const fetchFn = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? (() => Date.now());
  const cacheDir = options.cacheDir ?? join(process.cwd(), ".cache", "photo-sync");
  const agent = options.agent ?? contactAgent(options.contact);
  const refresh = Boolean(options.refresh);
  const offline = Boolean(options.offline);
  const last = new Map();
  const queues = new Map();
  mkdirSync(cacheDir, { recursive: true });

  function cached(url) {
    const path = join(cacheDir, cacheKey(url));
    if (!existsSync(path) || refresh) return null;
    return readFileSync(path);
  }

  function remember(url, buf) {
    writeFileSync(join(cacheDir, cacheKey(url)), buf);
  }

  async function pace(host) {
    const wait = hostGap(host) - (now() - (last.get(host) ?? 0));
    if (wait > 0) await sleep(wait);
    last.set(host, now());
  }

  async function request(url, asBuffer) {
    const hit = cached(url);
    if (hit) return asBuffer ? hit : hit.toString("utf8");
    if (offline) throw new Error(`offline cache miss ${url}`);
    const host = new URL(url).hostname;
    let attempt = 0;
    while (true) {
      await pace(host);
      const headers = { "user-agent": agent, accept: "*/*" };
      let response;
      try {
        response = await fetchFn(url, { headers, redirect: "follow", signal: AbortSignal.timeout(60000) });
      } catch (error) {
        if (attempt >= BACKOFF.length) throw error;
        await sleep(BACKOFF[attempt]);
        attempt += 1;
        continue;
      }
      if (response.status === 429 || response.status === 503) {
        if (attempt >= BACKOFF.length) throw new Error(`stopped ${url} after backoff`);
        const hinted = retryAfterMs(response.headers.get("retry-after"), now());
        await sleep(hinted ?? BACKOFF[attempt]);
        attempt += 1;
        continue;
      }
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      const buf = Buffer.from(await response.arrayBuffer());
      const wikiError = mediawikiError(url, buf);
      if (wikiError?.code === "maxlag") {
        if (attempt >= 20) throw new Error(`maxlag ${url}`);
        const hinted = retryAfterMs(response.headers.get("retry-after"), now());
        const lagWait = Math.ceil((wikiError.lag + 1) * 1000);
        await sleep(Math.max(hinted ?? 0, lagWait, BACKOFF[Math.min(attempt, BACKOFF.length - 1)]));
        attempt += 1;
        continue;
      }
      if (wikiError) throw new Error(`${wikiError.code} ${url}`);
      remember(url, buf);
      return asBuffer ? buf : buf.toString("utf8");
    }
  }

  function enqueue(host, work) {
    const prev = queues.get(host) ?? Promise.resolve();
    const next = prev.then(work, work);
    queues.set(host, next.catch(() => {}));
    return next;
  }

  return {
    agent,
    refresh,
    offline,
    text(url) {
      return enqueue(new URL(url).hostname, () => request(url, false));
    },
    buffer(url) {
      return enqueue(new URL(url).hostname, () => request(url, true));
    },
    async json(url) {
      return JSON.parse(await this.text(url));
    },
  };
}
