import { readFileSync } from "node:fs";
import { join } from "node:path";
import { commonsFile, commonsRecord } from "./commons.mjs";
import { renderPortrait, writePortrait } from "./image.mjs";
import { chooseNameMatch, displayFecName, fecNamesMatch } from "./match.mjs";
import { fileKey, readReviews } from "./reviews.mjs";
import { approvedQueued, approvedReplacement, dropUnlocked, fatal, groupPhoto, heldReview, licenseAllowed, photoImageChanged, pinnedApproved, rejectedEntity, reviewAmong, samePhotoName } from "./shared.mjs";
import { dropPhotoFiles, mergeRecord } from "./store.mjs";
import { fillRoleLabels, getEntities, searchEntities, searchQueries, stateIds } from "./wikidata.mjs";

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

function reviewKeys(seat, key, fec) {
  return [key, fec?.candidateId, seat.bioguide];
}

function namedPhoto(store, id, name, exactId = false) {
  const key = photoKey(store, id);
  const photo = key ? store.photos[key] : null;
  if (!photo) return null;
  if (exactId || samePhotoName(photo.name, name)) return { key, photo };
  return null;
}

function heldSeat(store, seat, fec) {
  return namedPhoto(store, seat.bioguide, seat.name, Boolean(seat.bioguide)) ?? namedPhoto(store, fec?.candidateId, seat.name) ?? namedPhoto(store, incomingPhotoKey(seat), seat.name);
}

function dropMismatched(root, store, seat, dryRun) {
  const seatKey = incomingPhotoKey(seat);
  const key = photoKey(store, seatKey);
  const photo = key ? store.photos[key] : null;
  if (!photo || photo.locked) return;
  if (seat.bioguide && photoKey(store, seat.bioguide) === key) return;
  if (samePhotoName(photo.name, seat.name)) return;
  delete store.aliases[seatKey];
  if (key === seatKey || key.startsWith("inc120-")) dropUnlocked(root, store, key, dryRun);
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

async function saveSeatPhoto(root, http, store, seat, fec, key, entity, file, review, options, gaps, queued) {
  const approved = review?.decision === "approve" && review.file ? review : null;
  if (approved && fileKey(file.pageUrl) !== fileKey(approved.file) && fileKey(file.title) !== fileKey(approved.file)) {
    queued.push(queueItem(seat, key, entity.id, approved.file, "approved file unavailable"));
    return;
  }
  if (!licenseAllowed(file, approved)) {
    queued.push(queueItem(seat, key, entity.id, file, file?.license?.reason ?? "unknown-license"));
    return;
  }
  if (!approved && file.license.license?.startsWith("CC") && !file.author) {
    queued.push(queueItem(seat, key, entity.id, file, "missing author"));
    return;
  }
  if (!approved && groupPhoto(file)) {
    queued.push(queueItem(seat, key, entity.id, file, "group photo"));
    return;
  }
  let buf;
  try {
    buf = await http.buffer(file.thumbUrl);
  } catch (error) {
    if (fatal(error)) throw error;
    gaps.push({ key, name: seat.name, state: seat.state, reason: "image download failed" });
    return;
  }
  const canon = photoKey(store, seat.bioguide) ?? photoKey(store, fec?.candidateId) ?? photoKey(store, key) ?? seat.bioguide ?? fec?.candidateId ?? key;
  const held = store.photos[canon];
  if (held?.locked) return;
  const previous = held ? { src: held.src, small: held.small } : null;
  const pinned = Boolean(approved && (fileKey(file.pageUrl) === fileKey(approved.file) || fileKey(file.title) === fileKey(approved.file)));
  if (held && fileKey(held.sourceUrl) !== fileKey(file.pageUrl) && !pinned) {
    queued.push(queueItem(seat, key, entity.id, file, "wikidata image changed"));
    return;
  }
  const crop = approved?.crop ?? review?.crop ?? null;
  const rendered = await renderPortrait(buf, canon, options.quality ?? 72, crop);
  if (rendered?.wide) {
    queued.push(queueItem(seat, key, entity.id, file, "wide image needs a manual crop"));
    return;
  }
  if (!rendered) {
    gaps.push({ key, name: seat.name, state: seat.state, reason: "image too small" });
    return;
  }
  const owner = usedOwner(store, rendered.hash, file.pageUrl, entity.id);
  if (owner && owner !== canon) {
    aliasSeat(store, seat, key, owner);
    if (fec?.candidateId) store.aliases[fec.candidateId] = owner;
    return;
  }
  if (!options.dryRun) writePortrait(root, rendered);
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const identity = {
    method: approved ? "reviewed" : "name-state-role",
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
  const record = commonsRecord({ name: seat.name, state: seat.state }, file, rendered, today, identity);
  if (crop && rendered.crop) record.cropBox = { left: Math.round(Number(crop.left)), top: Math.round(Number(crop.top)), width: Math.round(Number(crop.width)), height: Math.round(Number(crop.height)) };
  mergeRecord(store, canon, record, aliases);
  if (previous && !options.dryRun) dropPhotoFiles(root, store, previous);
}

async function refreshHeldSeat(root, http, store, seat, fec, key, held, reviews, options, queued, gaps) {
  const keys = reviewKeys(seat, key, fec);
  const review = heldReview(reviews, keys, held.photo);
  if (review?.decision === "reject") {
    if (!held.photo.locked && (!review.file || fileKey(held.photo.sourceUrl) === fileKey(review.file) || fileKey(held.photo.imageSourceUrl) === fileKey(review.file) || held.photo.identity?.wikidata === review.wikidata)) {
      dropUnlocked(root, store, held.key, options.dryRun);
    }
    return;
  }
  if (approvedReplacement(review, held.photo)) {
    let file;
    try {
      file = await commonsFile(http, review.file);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: seat.name, state: seat.state, reason: "approved file unavailable" });
      return;
    }
    if (!file) {
      queued.push(queueItem(seat, key, held.photo.identity?.wikidata ?? null, review.file, "approved file unavailable"));
      return;
    }
    await saveSeatPhoto(root, http, store, seat, fec, key, { id: held.photo.identity?.wikidata, label: seat.name }, file, review, options, gaps, queued);
    return;
  }
  if (pinnedApproved(review, held.photo)) return;
  const wikidata = held.photo.identity?.wikidata;
  if (!wikidata) return;
  try {
    const entities = await getEntities(http, [wikidata]);
    const image = entities[wikidata]?.image;
    if (photoImageChanged(held.photo, image)) queued.push(queueItem(seat, key, wikidata, image, "wikidata image changed"));
  } catch (error) {
    if (fatal(error)) throw error;
    gaps.push({ key, name: seat.name, state: seat.state, reason: "entity read failed" });
  }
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
    const fec = fecMatch(seat, campaigns);
    if (options.ids && !options.ids.has(key) && !(seat.bioguide && options.ids.has(seat.bioguide)) && !(fec?.candidateId && options.ids.has(fec.candidateId))) continue;
    dropMismatched(root, store, seat, options.dryRun);
    const held = heldSeat(store, seat, fec);
    if (held?.photo.locked) {
      aliasSeat(store, seat, key, held.key);
      continue;
    }
    if (held) {
      const review = heldReview(reviews, reviewKeys(seat, key, fec), held.photo);
      await refreshHeldSeat(root, http, store, seat, fec, key, held, reviews, options, queued, gaps);
      if (review?.decision === "reject") continue;
      const kept = heldSeat(store, seat, fec);
      if (kept) {
        aliasSeat(store, seat, key, kept.key);
        continue;
      }
    }
    if (seat.bioguide && namedPhoto(store, seat.bioguide, seat.name, true)) {
      aliasSeat(store, seat, key, photoKey(store, seat.bioguide));
      continue;
    }
    if (fec?.ambiguous) {
      queued.push(queueItem(seat, key, null, null, "multiple FEC candidates match this seat"));
      continue;
    }
    if (seat.bioguide && await saveOfficial(root, http, store, seat, fec, options)) continue;
    if (fec && namedPhoto(store, fec.candidateId, seat.name)) {
      aliasSeat(store, seat, key, photoKey(store, fec.candidateId));
      if (seat.bioguide) store.aliases[seat.bioguide] = photoKey(store, fec.candidateId);
      continue;
    }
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
      entities = Object.values(await getEntities(http, hits.map((row) => row.id))).filter(Boolean).filter((entity) => !rejectedEntity(reviews, reviewKeys(seat, key, fec), entity));
      await fillRoleLabels(http, entities);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key, name: seat.name, state: seat.state, reason: "entity read failed" });
      continue;
    }
    const probe = { fecName: fec?.fecName ?? seat.name, name: display, state: seat.state, office: officeCode(seat), stateName: names[seat.state], stateQid: qids[seat.state] };
    const choice = chooseNameMatch(probe, entities, hits);
    let approved = null;
    let match = choice.match;
    if (choice.status !== "accept") {
      const pinned = choice.status === "queue" ? approvedQueued(reviews, reviewKeys(seat, key, fec), choice.queued) : null;
      if (!pinned) {
        if (choice.status === "queue") queued.push(queueItem(seat, key, choice.queued[0]?.entity.id ?? null, choice.queued[0]?.entity.image ?? null, choice.reason ?? "name match needs review"));
        else gaps.push({ key, name: seat.name, state: seat.state, reason: "no strict name match" });
        continue;
      }
      match = pinned.match;
      approved = pinned.review;
    }
    const entity = match.entity;
    const review = approved ?? reviewAmong(reviews, reviewKeys(seat, key, fec), entity.id, entity.image);
    if (review?.decision === "reject") {
      const current = heldSeat(store, seat, fec);
      if (current) dropUnlocked(root, store, current.key, options.dryRun);
      continue;
    }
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
    if (!file) {
      gaps.push({ key, name: seat.name, state: seat.state, reason: "Commons file metadata missing" });
      continue;
    }
    const licenseReview = review?.decision === "approve" && review.file ? review : reviewAmong(reviews, reviewKeys(seat, key, fec), entity.id, file.pageUrl) ?? reviewAmong(reviews, reviewKeys(seat, key, fec), entity.id, file.title);
    await saveSeatPhoto(root, http, store, seat, fec, key, entity, file, licenseReview, options, gaps, queued);
  }
  return { gaps, queued };
}
