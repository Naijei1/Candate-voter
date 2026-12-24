import { readFileSync } from "node:fs";
import { join } from "node:path";
import { commonsFile, commonsRecord } from "./commons.mjs";
import { renderPortrait, writePortrait } from "./image.mjs";
import { chooseNameMatch, displayFecName, fecNamesMatch } from "./match.mjs";
import { fileKey, readReviews, reviewFor } from "./reviews.mjs";
import { dropPhotoFiles, mergeRecord } from "./store.mjs";
import { fillRoleLabels, getEntities, searchEntities, searchQueries, stateIds } from "./wikidata.mjs";

function fatal(error) {
  const text = String(error);
  return text.includes("stopped") || text.includes("maxlag") || text.includes("offline") || text.includes("backoff");
}

export function incomingPhotoKey(seat) {
  if (seat.office === "senate") return `inc120-${seat.state}-senate-${seat.senateClass ?? 0}`;
  return `inc120-${seat.state}-house-${String(seat.district ?? 0).padStart(2, "0")}`;
}

function officeCode(seat) {
  return seat.office === "senate" ? "S" : "H";
}

function districtCode(seat) {
  if (seat.office === "senate") return "00";
  return String(seat.district ?? 0).padStart(2, "0");
}

function photoKey(store, id) {
  if (!id) return null;
  if (store.photos[id]) return id;
  return store.aliases[id] ?? null;
}

function fecMatch(seat, campaigns) {
  const office = officeCode(seat);
  const district = districtCode(seat);
  const hits = campaigns.filter((row) => row.state === seat.state && row.office === office && String(row.district ?? "00").padStart(2, "0") === district && fecNamesMatch(row.fecName, seat.name));
  return hits.length === 1 ? hits[0] : hits.length > 1 ? { ambiguous: true, hits } : null;
}

function queueItem(seat, key, wikidata, file, reason) {
  return { candidateId: key, fecName: seat.name, state: seat.state, office: seat.office, wikidata, file: file?.title ?? file ?? null, license: file?.license?.license ?? file?.license?.reason ?? null, reason, evidence: [wikidata, file?.pageUrl, seat.name, key].filter(Boolean) };
}

function usedOwner(store, hash, pageUrl, wikidata) {
  for (const [key, photo] of Object.entries(store.photos)) {
    if (hash && photo.sourceHash === hash) return key;
    if (pageUrl && photo.sourceUrl?.includes("commons.wikimedia.org") && fileKey(photo.sourceUrl) === fileKey(pageUrl)) return key;
    if (wikidata && photo.identity?.wikidata === wikidata) return key;
  }
  return null;
}

function aliasSeat(store, seat, key, owner) {
  store.aliases[key] = owner;
  if (seat.bioguide && seat.bioguide !== owner) store.aliases[seat.bioguide] = owner;
}

function dropUnlocked(root, store, key, dryRun) {
  const photo = store.photos[key];
  if (!photo || photo.locked) return;
  delete store.photos[key];
  for (const [alias, target] of Object.entries(store.aliases)) {
    if (target === key) delete store.aliases[alias];
  }
  if (!dryRun) dropPhotoFiles(root, store, photo);
}

async function downloadPortrait(http, url) {
  try {
    const buf = await http.buffer(url);
    if (buf.length < 1000 || buf[0] !== 0xff) return null;
    return buf;
  } catch (error) {
    if (fatal(error)) throw error;
    return null;
  }
}

async function saveOfficial(root, http, store, seat, fec, options) {
  const bioguide = seat.bioguide;
  const primary = `https://unitedstates.github.io/images/congress/450x550/${bioguide}.jpg`;
  const fallback = `https://bioguide.congress.gov/bioguide/photo/${bioguide[0]}/${bioguide}.jpg`;
  let sourceUrl = primary;
  let buf = await downloadPortrait(http, primary);
  if (!buf) {
    sourceUrl = fallback;
    buf = await downloadPortrait(http, fallback);
  }
  if (!buf) return false;
  const rendered = await renderPortrait(buf, bioguide, options.quality ?? 72, null, true);
  if (!rendered || rendered.wide) return false;
  if (!options.dryRun) writePortrait(root, rendered);
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const fecIds = fec?.candidateId ? [fec.candidateId] : [];
  mergeRecord(store, bioguide, {
    name: seat.name,
    state: seat.state,
    src: rendered.src,
    small: rendered.small,
    credit: "Official portrait, Biographical Directory of the U.S. Congress",
    author: "Biographical Directory of the U.S. Congress",
    license: "Public domain",
    licenseUrl: null,
    sourceUrl,
    imageSourceUrl: sourceUrl,
    sourceHash: rendered.hash,
    sourceDate: today,
    changes: "Cropped and resized",
    identity: { method: "bioguide", bioguide, fecIds, evidence: [sourceUrl, `bioguide:${bioguide}`] },
  }, [...fecIds, incomingPhotoKey(seat)]);
  if (fec?.candidateId && store.photos[fec.candidateId] && fec.candidateId !== bioguide) dropUnlocked(root, store, fec.candidateId, options.dryRun);
  store.aliases[incomingPhotoKey(seat)] = bioguide;
  if (fec?.candidateId) store.aliases[fec.candidateId] = bioguide;
  return true;
}

export function loadIncomingSeats(root) {
  return JSON.parse(readFileSync(join(root, "data", "incoming-congress-120.json"), "utf8")).seats;
}

export async function syncIncoming(root, http, store, people, options = {}) {
  const reviews = options.reviews ?? readReviews(root);
  const seats = (options.seats ?? loadIncomingSeats(root)).filter((seat) => seat.status !== "pending" && seat.name);
  const gaps = [];
  const queued = [];
  const names = JSON.parse(readFileSync(join(root, "data", "state-names.json"), "utf8"));
  const qids = options.stateQids ?? await stateIds(http);
  const campaigns = people.campaigns ?? [];
  for (const seat of seats) {
    const key = incomingPhotoKey(seat);
    if (options.ids && !options.ids.has(key) && !(seat.bioguide && options.ids.has(seat.bioguide))) continue;
    if (seat.bioguide && photoKey(store, seat.bioguide)) {
      aliasSeat(store, seat, key, photoKey(store, seat.bioguide));
      continue;
    }
    const fec = fecMatch(seat, campaigns);
    if (fec?.ambiguous) {
      queued.push(queueItem(seat, key, null, null, "multiple FEC candidates match this seat"));
      continue;
    }
    if (seat.bioguide && await saveOfficial(root, http, store, seat, fec, options)) continue;
    if (fec && photoKey(store, fec.candidateId)) {
      aliasSeat(store, seat, key, photoKey(store, fec.candidateId));
      if (seat.bioguide) store.aliases[seat.bioguide] = photoKey(store, fec.candidateId);
      continue;
    }
    if (photoKey(store, key)) continue;
    const fecName = fec?.fecName ?? seat.name;
    const display = fec ? displayFecName(fec.fecName) : seat.name;
    let hits = [];
    try {
      for (const query of searchQueries(fecName, display)) hits.push(...await searchEntities(http, query));
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: seat.name, state: seat.state, reason: "name search failed" });
      continue;
    }
    hits = [...new Map(hits.map((row) => [row.id, row])).values()];
    if (!hits.length) {
      gaps.push({ key, name: seat.name, state: seat.state, reason: "no Wikidata name match" });
      continue;
    }
    let entities;
    try {
      entities = Object.values(await getEntities(http, hits.map((row) => row.id))).filter(Boolean);
      await fillRoleLabels(http, entities);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: seat.name, state: seat.state, reason: "entity read failed" });
      continue;
    }
    const probe = { fecName: fec?.fecName ?? seat.name, name: display, state: seat.state, office: officeCode(seat), stateName: names[seat.state], stateQid: qids[seat.state] };
    const choice = chooseNameMatch(probe, entities, hits);
    if (choice.status !== "accept") {
      if (choice.status === "queue") queued.push(queueItem(seat, key, choice.queued[0]?.entity.id ?? null, choice.queued[0]?.entity.image ?? null, choice.reason ?? "name match needs review"));
      else gaps.push({ key, name: seat.name, state: seat.state, reason: "no strict name match" });
      continue;
    }
    const entity = choice.match.entity;
    const review = reviewFor(reviews, key, entity.id, entity.image) ?? (fec ? reviewFor(reviews, fec.candidateId, entity.id, entity.image) : null);
    if (review?.decision === "reject") continue;
    if (!entity.image && !(review?.decision === "approve" && review.file)) {
      gaps.push({ key, name: seat.name, state: seat.state, reason: "no free image on the Wikidata item" });
      continue;
    }
    const image = review?.decision === "approve" && review.file ? review.file : entity.image;
    let file;
    try {
      file = await commonsFile(http, image);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: seat.name, state: seat.state, reason: "Commons file metadata missing" });
      continue;
    }
    if (!file?.license?.ok) {
      queued.push(queueItem(seat, key, entity.id, file, file?.license?.reason ?? "unknown-license"));
      continue;
    }
    if (file.license.license?.startsWith("CC") && !file.author) {
      queued.push(queueItem(seat, key, entity.id, file, "missing author"));
      continue;
    }
    if (/\b(group photo|crowd|family portrait)\b/i.test(`${file.title ?? ""} ${file.description ?? ""}`)) {
      queued.push(queueItem(seat, key, entity.id, file, "group photo"));
      continue;
    }
    let buf;
    try {
      buf = await http.buffer(file.thumbUrl);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: seat.name, state: seat.state, reason: "image download failed" });
      continue;
    }
    const canon = seat.bioguide ?? fec?.candidateId ?? key;
    const rendered = await renderPortrait(buf, canon, options.quality ?? 72, review?.crop ?? null);
    if (rendered?.wide) {
      queued.push(queueItem(seat, key, entity.id, file, "wide image needs a manual crop"));
      continue;
    }
    if (!rendered) {
      gaps.push({ key, name: seat.name, state: seat.state, reason: "image too small" });
      continue;
    }
    const owner = usedOwner(store, rendered.hash, file.pageUrl, entity.id);
    if (owner) {
      aliasSeat(store, seat, key, owner);
      if (fec?.candidateId) store.aliases[fec.candidateId] = owner;
      continue;
    }
    if (!options.dryRun) writePortrait(root, rendered);
    const today = options.today ?? new Date().toISOString().slice(0, 10);
    const identity = {
      method: review?.decision === "approve" ? "reviewed" : "name-state-role",
      officeIds: canon.startsWith("inc120-") ? [key] : [],
      fecName: fec?.fecName ?? seat.name,
      wikidata: entity.id,
      fecIds: fec ? [fec.candidateId] : [],
      bioguide: seat.bioguide ?? undefined,
      evidence: [`https://www.wikidata.org/wiki/${entity.id}`, file.pageUrl, seat.name, seat.state, key, entity.label],
    };
    if (!identity.officeIds.length) delete identity.officeIds;
    if (!identity.bioguide) delete identity.bioguide;
    const aliases = [key, fec?.candidateId, seat.bioguide].filter((id) => id && id !== canon);
    mergeRecord(store, canon, commonsRecord({ name: seat.name, state: seat.state }, file, rendered, today, identity), aliases);
  }
  return { gaps, queued };
}
