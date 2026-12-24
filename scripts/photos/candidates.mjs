import { readFileSync } from "node:fs";
import { join } from "node:path";
import { commonsFile, commonsRecord } from "./commons.mjs";
import { extraFilers, campaignPeople, loadFecPeople } from "./fec.mjs";
import { renderPortrait, writePortrait } from "./image.mjs";
import { chooseNameMatch, displayFecName, fold, parseFecName } from "./match.mjs";
import { fileKey, readReviews, reviewFor } from "./reviews.mjs";
import { approvedQueued, approvedReplacement, dropUnlocked, fatal, groupPhoto, heldReview, licenseAllowed, photoImageChanged, pinnedApproved, rejectedEntity } from "./shared.mjs";
import { dropPhotoFiles, mergeRecord } from "./store.mjs";
import { failedSearchFresh, fecIdMatches, fillRoleLabels, getEntities, rememberFailedSearch, searchEntities, searchQueries, stateIds } from "./wikidata.mjs";

function officeLabel(office) {
  return office === "S" ? "Senate" : "House";
}

function canonKey(store, id) {
  return store.aliases[id] ?? (store.photos[id] ? id : null);
}

function existingPhoto(store, candidate) {
  const key = canonKey(store, candidate.candidateId);
  return key ? { key, photo: store.photos[key] } : null;
}

function exactHeld(photo) {
  const method = photo?.identity?.method;
  return method === "fec-id" || method === "bioguide" || method === "reviewed" || method === "curated";
}

function sameFoldedPerson(left, right) {
  const leftName = fold(displayFecName(left.fecName ?? left.name));
  const rightName = fold(displayFecName(right.fecName ?? right.name));
  return Boolean(leftName) && leftName === rightName && left.state === right.state;
}

function sameSurnameState(left, right) {
  const leftLast = parseFecName(left.fecName ?? left.name).last;
  const rightLast = parseFecName(right.fecName ?? right.name).last;
  return Boolean(leftLast) && leftLast === rightLast && left.state === right.state;
}

function claimApproved(reviews, row, qid) {
  const review = reviewFor(reviews, row.candidate.candidateId, qid, row.file ?? null);
  return review?.decision === "approve";
}

function samePersonClaim(store, left, right) {
  if (left.candidate.candidateId === right.candidate.candidateId) return true;
  const a = existingPhoto(store, left.candidate);
  const b = existingPhoto(store, right.candidate);
  if (a && b && a.key === b.key) return true;
  if (a && (right.candidate.candidateId === a.key || store.aliases[right.candidate.candidateId] === a.key)) return true;
  if (b && (left.candidate.candidateId === b.key || store.aliases[left.candidate.candidateId] === b.key)) return true;
  if (!left.exact || !right.exact) return false;
  return sameFoldedPerson(left.candidate, right.candidate) || sameSurnameState(left.candidate, right.candidate);
}

function claimConflict(store, claims) {
  for (let i = 0; i < claims.length; i += 1) {
    for (let j = i + 1; j < claims.length; j += 1) {
      if (!samePersonClaim(store, claims[i], claims[j])) return true;
    }
  }
  return false;
}

function heldClaims(store, rows) {
  const claims = new Map();
  for (const candidate of rows) {
    const held = existingPhoto(store, candidate);
    const qid = held?.photo?.identity?.wikidata;
    if (!qid) continue;
    const list = claims.get(qid) ?? [];
    if (!list.some((row) => row.candidate.candidateId === candidate.candidateId)) {
      list.push({ candidate, exact: exactHeld(held.photo) || Boolean(held.photo.identity?.fecIds?.includes(candidate.candidateId) || held.photo.identity?.bioguide), file: held.photo.sourceUrl });
    }
    claims.set(qid, list);
  }
  for (const [key, photo] of Object.entries(store.photos)) {
    const qid = photo.identity?.wikidata;
    if (!qid) continue;
    const list = claims.get(qid) ?? [];
    if (list.some((row) => existingPhoto(store, row.candidate)?.key === key || row.candidate.candidateId === key)) continue;
    list.push({
      candidate: { candidateId: key, fecName: photo.identity?.fecName ?? photo.name, name: photo.name, state: photo.state, office: photo.identity?.fecIds?.[0]?.startsWith("S") ? "S" : "H" },
      exact: exactHeld(photo) || Boolean(photo.identity?.fecIds?.length || photo.identity?.bioguide),
      file: photo.sourceUrl,
      heldKey: key,
    });
    claims.set(qid, list);
  }
  return claims;
}

function dropClaimConflicts(store, claims, queued, ids, reviews = {}) {
  const blocked = new Set();
  for (const [qid, rows] of claims) {
    const heldRows = rows.filter((row) => row.heldKey || existingPhoto(store, row.candidate));
    const newRows = rows.filter((row) => !row.heldKey && !existingPhoto(store, row.candidate));
    if (heldRows.length >= 2 && claimConflict(store, heldRows)) {
      for (const row of heldRows) {
        if (ids && !ids.has(row.candidate.candidateId)) continue;
        if (claimApproved(reviews, row, qid)) continue;
        queued.push(queueItem(row.candidate, qid, null, "another candidate claims this Wikidata item"));
      }
    }
    if (heldRows.length) {
      for (const row of newRows) {
        if (ids && !ids.has(row.candidate.candidateId)) continue;
        if (claimApproved(reviews, row, qid)) continue;
        if (heldRows.some((held) => samePersonClaim(store, held, row))) continue;
        blocked.add(row.candidate.candidateId);
        queued.push(queueItem(row.candidate, qid, null, "another candidate claims this Wikidata item"));
      }
      continue;
    }
    if (newRows.length < 2 || !claimConflict(store, newRows)) continue;
    for (const row of newRows) {
      if (ids && !ids.has(row.candidate.candidateId)) continue;
      if (claimApproved(reviews, row, qid)) continue;
      blocked.add(row.candidate.candidateId);
      queued.push(queueItem(row.candidate, qid, null, "another candidate claims this Wikidata item"));
    }
  }
  return blocked;
}

function approvedOwner(reviews, candidate, photo) {
  const wikidata = photo?.identity?.wikidata;
  const review = reviewFor(reviews, candidate.candidateId, wikidata, photo?.sourceUrl)
    ?? reviewFor(reviews, candidate.candidateId, wikidata, photo?.imageSourceUrl)
    ?? reviewFor(reviews, candidate.candidateId, wikidata, null);
  return review?.decision === "approve";
}

function ownerForCandidate(store, candidate, owner, reviews, exactClaim, wikidata) {
  if (!owner) return false;
  if (owner === candidate.candidateId || store.aliases[candidate.candidateId] === owner) return true;
  const photo = store.photos[owner];
  if (!photo) return false;
  if ((photo.identity?.fecIds ?? []).includes(candidate.candidateId)) return true;
  if (candidate.bioguide && photo.identity?.bioguide === candidate.bioguide) return true;
  if (approvedOwner(reviews, candidate, photo)) return true;
  if (!exactClaim || !exactHeld(photo)) return false;
  const held = { fecName: photo.identity?.fecName ?? photo.name, name: photo.name, state: photo.state };
  if (sameFoldedPerson(candidate, held)) return true;
  return Boolean(wikidata && photo.identity?.wikidata === wikidata) && sameSurnameState(candidate, held);
}

function usedIndex(store) {
  const hashes = new Map();
  const files = new Map();
  const wikidata = new Map();
  for (const [key, photo] of Object.entries(store.photos)) {
    if (photo.sourceHash) hashes.set(photo.sourceHash, key);
    if (photo.sourceUrl?.includes("commons.wikimedia.org")) files.set(fileKey(photo.sourceUrl), key);
    if (photo.identity?.wikidata) wikidata.set(photo.identity.wikidata, key);
  }
  return { hashes, files, wikidata };
}

function queueItem(candidate, wikidata, file, reason, signals = []) {
  return {
    candidateId: candidate.candidateId,
    fecName: candidate.fecName,
    state: candidate.state,
    office: officeLabel(candidate.office),
    wikidata,
    file: file?.title ?? file ?? null,
    license: file?.license?.license ?? file?.license?.reason ?? null,
    reason,
    evidence: [wikidata, file?.pageUrl, candidate.fecName, candidate.candidateId, ...signals].filter(Boolean),
  };
}

function applyReject(root, store, candidate, review, dryRun) {
  const held = existingPhoto(store, candidate);
  if (!held || held.photo.locked) return;
  if (!review.file || fileKey(held.photo.sourceUrl) === fileKey(review.file) || fileKey(held.photo.imageSourceUrl) === fileKey(review.file) || held.photo.identity?.wikidata === review.wikidata) {
    dropUnlocked(root, store, held.key, dryRun);
  }
}

async function attachPhoto(root, http, store, candidate, file, identity, options, approved, reviews = {}) {
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const key = canonKey(store, candidate.candidateId) ?? candidate.candidateId;
  const held = store.photos[key];
  if (held?.locked) return { status: "held" };
  const previous = held ? { src: held.src, small: held.small } : null;
  const pinned = Boolean(approved && (fileKey(file.pageUrl) === fileKey(approved.file) || fileKey(file.title) === fileKey(approved.file)));
  if (held && fileKey(held.sourceUrl) !== fileKey(file.pageUrl) && !pinned) {
    return { status: "queue", reason: "wikidata image changed" };
  }
  let buf;
  try {
    buf = await http.buffer(file.thumbUrl);
  } catch (error) {
    if (fatal(error)) throw error;
    return { status: "gap", reason: "image download failed" };
  }
  const crop = pinned ? approved.crop ?? null : null;
  const rendered = await renderPortrait(buf, key, options.quality ?? 72, crop);
  if (rendered?.wide) return { status: "queue", reason: "wide image needs a manual crop" };
  if (!rendered) return { status: "gap", reason: "image too small" };
  const used = usedIndex(store);
  const owner = used.hashes.get(rendered.hash) ?? used.files.get(fileKey(file.pageUrl)) ?? (identity.wikidata ? used.wikidata.get(identity.wikidata) : null);
  if (owner && owner !== key) {
    if (ownerForCandidate(store, candidate, owner, reviews, identity.method === "fec-id" || identity.method === "bioguide" || identity.method === "reviewed", identity.wikidata)) return { status: "alias", owner };
    return { status: "queue", reason: "another candidate claims this Wikidata item" };
  }
  if (!options.dryRun) writePortrait(root, rendered);
  const record = commonsRecord({ name: displayFecName(candidate.fecName), state: candidate.state }, file, rendered, today, identity);
  if (crop) record.cropBox = { left: Math.round(Number(crop.left)), top: Math.round(Number(crop.top)), width: Math.round(Number(crop.width)), height: Math.round(Number(crop.height)) };
  const aliases = [...(candidate.aliasIds ?? []), candidate.candidateId].filter((id) => id && id !== key);
  mergeRecord(store, key, record, aliases);
  if (previous && !options.dryRun) dropPhotoFiles(root, store, previous);
  return { status: "saved" };
}

async function replaceHeld(root, http, store, candidate, held, review, options, queued, gaps, reviews = {}) {
  let file;
  try {
    file = await commonsFile(http, review.file);
  } catch (error) {
    if (fatal(error)) throw error;
    gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "approved file unavailable" });
    return;
  }
  if (!file) {
    queued.push(queueItem(candidate, held.photo.identity?.wikidata ?? null, review.file, "approved file unavailable"));
    gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "approved file unavailable" });
    return;
  }
  const identity = {
    ...(held.photo.identity ?? {}),
    method: "reviewed",
    fecIds: held.photo.identity?.fecIds ?? [candidate.candidateId],
    fecName: candidate.fecName,
    wikidata: held.photo.identity?.wikidata,
    evidence: [...new Set([...(held.photo.identity?.evidence ?? []), file.pageUrl, candidate.fecName, candidate.candidateId])],
  };
  const result = await attachPhoto(root, http, store, candidate, file, identity, options, review, reviews);
  if (result.status === "alias") store.aliases[candidate.candidateId] = result.owner;
  if (result.status === "queue") queued.push(queueItem(candidate, identity.wikidata, file, result.reason));
  if (result.status === "gap") gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: result.reason });
}

async function refreshHeld(root, http, store, candidate, held, reviews, options, queued, gaps) {
  const review = heldReview(reviews, [candidate.candidateId], held.photo);
  if (review?.decision === "reject") {
    applyReject(root, store, candidate, review, options.dryRun);
    return;
  }
  if (approvedReplacement(review, held.photo)) {
    await replaceHeld(root, http, store, candidate, held, review, options, queued, gaps, reviews);
    return;
  }
  if (pinnedApproved(review, held.photo)) return;
  const wikidata = held.photo.identity?.wikidata;
  if (!wikidata) return;
  try {
    const entities = await getEntities(http, [wikidata]);
    const image = entities[wikidata]?.image;
    if (photoImageChanged(held.photo, image)) queued.push(queueItem(candidate, wikidata, image, "wikidata image changed"));
  } catch (error) {
    if (fatal(error)) throw error;
    gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "entity read failed" });
  }
}

function usableEntities(reviews, keys, entities) {
  return entities.filter((entity) => !rejectedEntity(reviews, keys, entity));
}

function legislatorMaps(current, historical) {
  const byFec = new Map();
  for (const row of [...historical, ...current]) {
    const bioguide = row.id?.bioguide;
    for (const fec of row.id?.fec ?? []) {
      if (fec && bioguide) byFec.set(fec, bioguide);
    }
  }
  return byFec;
}

export async function loadCandidatePeople(root, http, options = {}) {
  const fecRows = await loadFecPeople(root, http, Boolean(options.refresh));
  const campaigns = campaignPeople(root, fecRows);
  const extras = extraFilers(fecRows, new Set(campaigns.map((row) => row.candidateId)));
  return { campaigns, extras, fecRows };
}

export async function syncFecIds(root, http, store, people, options = {}) {
  const reviews = options.reviews ?? readReviews(root);
  const gaps = [];
  const queued = [];
  const current = await http.json("https://unitedstates.github.io/congress-legislators/legislators-current.json");
  const historical = await http.json("https://unitedstates.github.io/congress-legislators/legislators-historical.json");
  const byFec = legislatorMaps(current, historical);
  const rows = [...people.campaigns, ...people.extras];
  const need = [];
  for (const candidate of rows) {
    if (options.ids && !options.ids.has(candidate.candidateId)) continue;
    const held = existingPhoto(store, candidate);
    if (held?.photo.locked) continue;
    const bioguide = byFec.get(candidate.candidateId);
    if (bioguide && store.photos[bioguide]) {
      store.aliases[candidate.candidateId] = bioguide;
      continue;
    }
    if (held) {
      await refreshHeld(root, http, store, candidate, held, reviews, options, queued, gaps);
      continue;
    }
    need.push(candidate);
  }
  const matches = await fecIdMatches(http, need.map((row) => row.candidateId));
  console.log(JSON.stringify({ stage: "fec-id", pending: need.length, matched: matches.size }));
  const pending = [];
  for (const candidate of need) {
    const hits = matches.get(candidate.candidateId) ?? [];
    const unique = [...new Map(hits.map((row) => [row.id, row])).values()];
    if (!unique.length) continue;
    if (unique.length > 1) {
      queued.push(queueItem(candidate, unique[0].id, unique[0].image, "multiple Wikidata items share this FEC ID"));
      continue;
    }
    const hit = unique[0];
    const mapped = byFec.get(candidate.candidateId);
    if (mapped && hit.bioguide && mapped !== hit.bioguide) {
      queued.push(queueItem(candidate, hit.id, hit.image, "FEC ID and bioguide disagree"));
      continue;
    }
    if (hit.bioguide && store.photos[hit.bioguide]) {
      store.aliases[candidate.candidateId] = hit.bioguide;
      continue;
    }
    pending.push({ candidate, hit });
  }
  const reviewed = [];
  for (const row of pending) {
    const review = reviewFor(reviews, row.candidate.candidateId, row.hit.id, row.hit.image);
    if (review?.decision === "reject") {
      applyReject(root, store, row.candidate, review, options.dryRun);
      continue;
    }
    reviewed.push(row);
  }
  const claims = heldClaims(store, rows);
  for (const row of reviewed) {
    const list = claims.get(row.hit.id) ?? [];
    if (!list.some((item) => item.candidate.candidateId === row.candidate.candidateId)) list.push({ candidate: row.candidate, exact: true, file: row.hit.image });
    claims.set(row.hit.id, list);
  }
  const blocked = dropClaimConflicts(store, claims, queued, options.ids, reviews);
  for (const { candidate, hit } of reviewed) {
    if (blocked.has(candidate.candidateId)) continue;
    const used = usedIndex(store);
    if (used.wikidata.has(hit.id) && used.wikidata.get(hit.id) !== candidate.candidateId && used.wikidata.get(hit.id) !== canonKey(store, candidate.candidateId)) {
      if (ownerForCandidate(store, candidate, used.wikidata.get(hit.id), reviews, true, hit.id)) {
        store.aliases[candidate.candidateId] = used.wikidata.get(hit.id);
        continue;
      }
      queued.push(queueItem(candidate, hit.id, hit.image, "another candidate claims this Wikidata item"));
      continue;
    }
    let review = reviewFor(reviews, candidate.candidateId, hit.id, hit.image);
    if (review?.decision === "reject") {
      applyReject(root, store, candidate, review, options.dryRun);
      continue;
    }
    let image = review?.decision === "approve" && review.file ? review.file : hit.image;
    if (!image) {
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "no free image on the Wikidata item" });
      continue;
    }
    review = reviewFor(reviews, candidate.candidateId, hit.id, image);
    if (review?.decision === "reject") {
      applyReject(root, store, candidate, review, options.dryRun);
      continue;
    }
    const approved = review?.decision === "approve" && review.file ? review : null;
    if (approved) image = approved.file;
    let file;
    try {
      file = await commonsFile(http, image);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "Commons file metadata missing" });
      continue;
    }
    if (!file) {
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "Commons file metadata missing" });
      continue;
    }
    if (!licenseAllowed(file, approved)) {
      queued.push(queueItem(candidate, hit.id, file, file.license.reason));
      continue;
    }
    if (!approved && file.license.license?.startsWith("CC") && !file.author) {
      queued.push(queueItem(candidate, hit.id, file, "missing author"));
      continue;
    }
    if (!approved && groupPhoto(file)) {
      queued.push(queueItem(candidate, hit.id, file, "group photo"));
      continue;
    }
    const identity = {
      method: approved ? "reviewed" : "fec-id",
      fecIds: [candidate.candidateId],
      fecName: candidate.fecName,
      wikidata: hit.id,
      evidence: [`https://www.wikidata.org/wiki/${hit.id}`, `fec:${candidate.candidateId}`, file.pageUrl, candidate.fecName],
    };
    const result = await attachPhoto(root, http, store, candidate, file, identity, options, approved, reviews);
    if (result.status === "alias") store.aliases[candidate.candidateId] = result.owner;
    if (result.status === "queue") queued.push(queueItem(candidate, hit.id, file, result.reason));
    if (result.status === "gap") gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: result.reason });
  }
  return { gaps, queued };
}

function stateNames(root) {
  return JSON.parse(readFileSync(join(root, "data", "state-names.json"), "utf8"));
}

export async function syncNames(root, http, store, people, options = {}) {
  const reviews = options.reviews ?? readReviews(root);
  const gaps = [];
  const queued = [];
  const names = stateNames(root);
  const qids = options.stateQids ?? await stateIds(http);
  const rows = people.campaigns.filter((row) => row.inTotals !== false);
  const pending = [];
  let seen = 0;
  for (const candidate of rows) {
    if (options.ids && !options.ids.has(candidate.candidateId)) continue;
    const held = existingPhoto(store, candidate);
    if (held?.photo.locked) continue;
    if (held) {
      await refreshHeld(root, http, store, candidate, held, reviews, options, queued, gaps);
      continue;
    }
    seen += 1;
    if (seen === 1 || seen % 25 === 0) console.error(JSON.stringify({ stage: "names", seen, candidateId: candidate.candidateId, receipts: candidate.receipts }));
    const display = displayFecName(candidate.fecName);
    const queryList = searchQueries(candidate.fecName, display);
    let hits = [];
    try {
      for (const query of queryList) {
        if (failedSearchFresh(root, `${candidate.candidateId}:${query}`)) continue;
        const found = await searchEntities(http, query);
        if (!found.length) rememberFailedSearch(root, `${candidate.candidateId}:${query}`);
        hits.push(...found);
      }
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "name search failed" });
      continue;
    }
    hits = [...new Map(hits.map((row) => [row.id, row])).values()];
    if (!hits.length) continue;
    let entities;
    try {
      const raw = await getEntities(http, hits.map((row) => row.id));
      entities = usableEntities(reviews, [candidate.candidateId], Object.values(raw).filter(Boolean));
      await fillRoleLabels(http, entities);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "entity read failed" });
      continue;
    }
    const probe = { ...candidate, name: display, stateName: names[candidate.state], stateQid: qids[candidate.state] };
    const choice = chooseNameMatch(probe, entities, hits);
    if (choice.status === "none") continue;
    let approved = null;
    let match = choice.match;
    if (choice.status === "queue") {
      const pinned = approvedQueued(reviews, [candidate.candidateId], choice.queued);
      if (!pinned) {
        for (const row of choice.queued) {
          queued.push(queueItem(candidate, row.entity.id, row.entity.image, choice.reason ?? row.result.reason, row.result.signals));
        }
        continue;
      }
      match = pinned.match;
      approved = pinned.review;
    }
    pending.push({ candidate, match, approved });
  }
  const reviewed = [];
  for (const row of pending) {
    const review = row.approved ?? reviewFor(reviews, row.candidate.candidateId, row.match.entity.id, row.match.entity.image);
    if (review?.decision === "reject") {
      applyReject(root, store, row.candidate, review, options.dryRun);
      continue;
    }
    reviewed.push(row);
  }
  const claims = heldClaims(store, rows);
  for (const row of reviewed) {
    const qid = row.match.entity.id;
    const list = claims.get(qid) ?? [];
    if (!list.some((item) => item.candidate.candidateId === row.candidate.candidateId)) list.push({ candidate: row.candidate, exact: false, file: row.match.entity.image });
    claims.set(qid, list);
  }
  const blocked = dropClaimConflicts(store, claims, queued, options.ids, reviews);
  for (const { candidate, match, approved: pinned } of reviewed) {
    const entity = match.entity;
    if (blocked.has(candidate.candidateId)) continue;
    let approved = pinned;
    let review = approved ?? reviewFor(reviews, candidate.candidateId, entity.id, entity.image);
    if (review?.decision === "reject") {
      applyReject(root, store, candidate, review, options.dryRun);
      continue;
    }
    const used = usedIndex(store);
    if (used.wikidata.has(entity.id) && used.wikidata.get(entity.id) !== candidate.candidateId && used.wikidata.get(entity.id) !== canonKey(store, candidate.candidateId)) {
      if (ownerForCandidate(store, candidate, used.wikidata.get(entity.id), reviews, false, entity.id)) {
        store.aliases[candidate.candidateId] = used.wikidata.get(entity.id);
        continue;
      }
      queued.push(queueItem(candidate, entity.id, entity.image, "another candidate claims this Wikidata item"));
      continue;
    }
    let image = review?.decision === "approve" && review.file ? review.file : entity.image;
    if (!image) {
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "no free image on the Wikidata item" });
      continue;
    }
    review = review?.decision === "approve" && review.file ? review : reviewFor(reviews, candidate.candidateId, entity.id, image);
    if (review?.decision === "reject") {
      applyReject(root, store, candidate, review, options.dryRun);
      continue;
    }
    approved = review?.decision === "approve" && review.file ? review : approved;
    if (approved) image = approved.file;
    let file;
    try {
      file = await commonsFile(http, image);
    } catch (error) {
      if (fatal(error)) throw error;
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "Commons file metadata missing" });
      continue;
    }
    if (!file) {
      gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: "Commons file metadata missing" });
      continue;
    }
    if (approved && fileKey(file.pageUrl) !== fileKey(approved.file) && fileKey(file.title) !== fileKey(approved.file)) {
      queued.push(queueItem(candidate, entity.id, approved.file, "approved file unavailable"));
      continue;
    }
    if (!licenseAllowed(file, approved) || (!approved && ((file.license.license?.startsWith("CC") && !file.author) || groupPhoto(file)))) {
      queued.push(queueItem(candidate, entity.id, file, !licenseAllowed(file, approved) ? file.license.reason : !file.author ? "missing author" : "group photo"));
      continue;
    }
    const identity = {
      method: approved ? "reviewed" : "name-state-role",
      fecIds: [candidate.candidateId],
      fecName: candidate.fecName,
      wikidata: entity.id,
      evidence: [
        `https://www.wikidata.org/wiki/${entity.id}`,
        file.pageUrl,
        candidate.fecName,
        candidate.state,
        officeLabel(candidate.office),
        entity.label,
        entity.description,
        ...(match.result?.signals ?? []),
      ].filter(Boolean),
    };
    const result = await attachPhoto(root, http, store, candidate, file, identity, options, approved, reviews);
    if (result.status === "alias") store.aliases[candidate.candidateId] = result.owner;
    if (result.status === "queue") queued.push(queueItem(candidate, entity.id, file, result.reason, match.result?.signals ?? []));
    if (result.status === "gap") gaps.push({ key: candidate.candidateId, name: candidate.fecName, state: candidate.state, reason: result.reason });
  }
  return { gaps, queued };
}
