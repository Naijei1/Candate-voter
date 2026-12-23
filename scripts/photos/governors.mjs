import { commonsFile, commonsRecord } from "./commons.mjs";
import { renderPortrait, writePortrait } from "./image.mjs";
import { fileKey, readReviews, reviewFor } from "./reviews.mjs";
import { dropPhotoFiles, mergeRecord } from "./store.mjs";

const SPARQL = `SELECT ?state ?iso ?gov ?govLabel ?image WHERE { ?state wdt:P31 wd:Q35657 . ?state wdt:P300 ?iso . ?state wdt:P6 ?gov . OPTIONAL { ?gov wdt:P18 ?image } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`;

function fold(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function namesMatch(left, right) {
  const a = fold(left).split(" ").filter(Boolean);
  const b = fold(right).split(" ").filter(Boolean);
  if (!a.length || !b.length) return false;
  if (a.at(-1) !== b.at(-1)) return false;
  return a[0] === b[0] || a.includes(b[0]) || b.includes(a[0]);
}

function sameOfficeName(left, right) {
  return String(left ?? "").trim().replace(/\s+/g, " ").toLowerCase() === String(right ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function postal(iso) {
  const match = /^US-([A-Z]{2})$/.exec(String(iso ?? ""));
  return match ? match[1] : null;
}

function officeTied(page, name, stateName) {
  const blob = fold(`${page.title ?? ""} ${page.description ?? ""} ${page.terms?.description?.[0] ?? ""}`);
  return blob.includes("governor") && blob.includes(fold(stateName)) && (namesMatch(page.title ?? "", name) || fold(page.title ?? "").includes(fold(name)));
}

function fatal(error) {
  const text = String(error);
  return text.includes("stopped") || text.includes("maxlag") || text.includes("offline") || text.includes("backoff");
}

async function wikiImage(http, name, stateName) {
  const exact = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(name)}&prop=pageprops|description|pageterms&ppprop=wikibase_item|page_image_free&format=json&maxlag=5`;
  const exactData = await http.json(exact);
  for (const page of Object.values(exactData.query?.pages ?? {})) {
    const image = page.pageprops?.page_image_free;
    if (image && officeTied(page, name, stateName)) return { image: `File:${image}`, wikidata: page.pageprops?.wikibase_item ?? null, title: page.title };
  }
  const search = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${name} governor of ${stateName}`)}&gsrlimit=5&prop=pageprops|description|pageterms&ppprop=wikibase_item|page_image_free&format=json&maxlag=5`;
  const data = await http.json(search);
  for (const page of Object.values(data.query?.pages ?? {})) {
    const image = page.pageprops?.page_image_free;
    if (!image || !officeTied(page, name, stateName)) continue;
    return { image: `File:${image}`, wikidata: page.pageprops?.wikibase_item ?? null, title: page.title };
  }
  return null;
}

function queueItem(governor, key, wikidata, file, reason) {
  return { candidateId: key, fecName: governor.name, state: governor.state, office: "Governor", wikidata, file: file?.title ?? file ?? null, license: file?.license?.license ?? file?.license?.reason ?? null, reason, evidence: [wikidata, file?.pageUrl, governor.name, key].filter(Boolean) };
}

function usable(file) {
  return Boolean(file?.license?.ok && !(file.license.license?.startsWith("CC") && !file.author));
}

function dropRecord(root, store, key, photo, dryRun) {
  if (!photo || photo.locked) return;
  delete store.photos[key];
  if (!dryRun) dropPhotoFiles(root, store, photo);
}

export async function syncGovernors(root, http, store, governors, options = {}) {
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const reviews = options.reviews ?? readReviews(root);
  const gaps = [];
  const queued = [];
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(SPARQL)}`;
  const data = await http.json(url);
  const rows = data.results?.bindings ?? [];
  for (const governor of governors) {
    const key = `gov-${governor.state}`;
    if (options.ids && !options.ids.has(key) && !options.ids.has(governor.state)) continue;
    if (store.photos[key]?.locked || store.photos["ky-governor"]?.locked && governor.state === "KY") {
      if (governor.state === "KY" && store.photos["ky-governor"]?.locked) store.aliases[key] = "ky-governor";
      continue;
    }
    const current = store.photos[key];
    const held = current && sameOfficeName(current.name, governor.name) ? current : null;
    const matches = rows.filter((row) => postal(row.iso?.value) === governor.state && namesMatch(row.govLabel?.value, governor.name));
    let image = matches.find((row) => row.image)?.image?.value ?? null;
    let wikidata = matches[0]?.gov?.value?.split("/").pop() ?? held?.identity?.wikidata ?? null;
    let evidenceName = matches[0]?.govLabel?.value ?? null;
    let review = reviewFor(reviews, key, wikidata, image);
    if (review?.decision === "reject") {
      if (current && (!review.file || fileKey(current.sourceUrl) === fileKey(review.file) || fileKey(current.imageSourceUrl) === fileKey(review.file))) {
        dropRecord(root, store, key, current, options.dryRun);
      }
      continue;
    }
    let approved = review?.decision === "approve" && review.file ? review : null;
    if (approved) image = approved.file;
    if (!image) {
      try {
        const wiki = await wikiImage(http, governor.name, governor.stateName);
        if (wiki) {
          image = wiki.image;
          wikidata = wiki.wikidata ?? wikidata;
          evidenceName = wiki.title;
        }
      } catch (error) {
        if (fatal(error)) throw error;
      }
      review = reviewFor(reviews, key, wikidata, image);
      if (review?.decision === "reject") {
        if (current && (!review.file || fileKey(current.sourceUrl) === fileKey(review.file) || fileKey(current.imageSourceUrl) === fileKey(review.file) || fileKey(image) === fileKey(review.file))) {
          dropRecord(root, store, key, current, options.dryRun);
        }
        continue;
      }
      if (review?.decision === "approve" && review.file) {
        approved = review;
        image = review.file;
      }
    }
    if (!matches.length && !image) {
      gaps.push({ key, name: governor.name, state: governor.state, reason: "no Wikidata head of government match" });
      continue;
    }
    if (!image) {
      gaps.push({ key, name: governor.name, state: governor.state, reason: "no free image on the Wikidata item" });
      continue;
    }
    let file = await commonsFile(http, image);
    if (!approved && !usable(file)) {
      try {
        const wiki = await wikiImage(http, governor.name, governor.stateName);
        if (wiki && fileKey(wiki.image) !== fileKey(image)) {
          image = wiki.image;
          wikidata = wiki.wikidata ?? wikidata;
          evidenceName = wiki.title;
          review = reviewFor(reviews, key, wikidata, image);
          if (review?.decision === "reject") {
            if (current && (!review.file || fileKey(current.sourceUrl) === fileKey(review.file) || fileKey(image) === fileKey(review.file))) {
              dropRecord(root, store, key, current, options.dryRun);
            }
            continue;
          }
          file = await commonsFile(http, image);
        }
      } catch (error) {
        if (fatal(error)) throw error;
      }
    }
    if (approved && (!file || fileKey(file.pageUrl) !== fileKey(approved.file) && fileKey(file.title) !== fileKey(approved.file))) {
      queued.push(queueItem(governor, key, wikidata, file ?? approved.file, "approved file unavailable"));
      gaps.push({ key, name: governor.name, state: governor.state, reason: "approved file unavailable" });
      continue;
    }
    if (!file) {
      gaps.push({ key, name: governor.name, state: governor.state, reason: "Commons file metadata missing" });
      continue;
    }
    if (!file.license.ok) {
      queued.push(queueItem(governor, key, wikidata, file, file.license.reason));
      gaps.push({ key, name: governor.name, state: governor.state, reason: file.license.reason });
      continue;
    }
    if (file.license.license.startsWith("CC") && !file.author) {
      queued.push(queueItem(governor, key, wikidata, file, "missing author"));
      gaps.push({ key, name: governor.name, state: governor.state, reason: "missing author" });
      continue;
    }
    const pinned = Boolean(approved && (fileKey(file.pageUrl) === fileKey(approved.file) || fileKey(file.title) === fileKey(approved.file)));
    if (held && fileKey(held.sourceUrl) !== fileKey(file.pageUrl) && !pinned) {
      queued.push(queueItem(governor, key, wikidata, file, "wikidata image changed"));
      continue;
    }
    let buf;
    try {
      buf = await http.buffer(file.thumbUrl);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: governor.name, state: governor.state, reason: "image download failed" });
      continue;
    }
    const rendered = await renderPortrait(buf, key, options.quality ?? 72, pinned ? approved.crop ?? null : null);
    if (rendered?.wide) {
      queued.push(queueItem(governor, key, wikidata, file, "wide image needs a manual crop"));
      if (!held) gaps.push({ key, name: governor.name, state: governor.state, reason: "wide image needs a manual crop" });
      continue;
    }
    if (!rendered) {
      gaps.push({ key, name: governor.name, state: governor.state, reason: "image too small" });
      continue;
    }
    if (!options.dryRun) writePortrait(root, rendered);
    const identity = {
      method: pinned ? "reviewed" : "office",
      officeIds: [key],
      wikidata,
      evidence: [
        wikidata ? `https://www.wikidata.org/wiki/${wikidata}` : null,
        file.pageUrl,
        governor.sources?.[0]?.url ?? "https://www.nga.org/governors/",
        governor.name,
        evidenceName,
        key,
      ].filter(Boolean),
    };
    mergeRecord(store, key, commonsRecord({ name: governor.name, state: governor.state }, file, rendered, today, identity));
  }
  return { gaps, queued };
}
