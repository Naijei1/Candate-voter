import { renderPortrait, writePortrait } from "./image.mjs";
import { mergeRecord } from "./store.mjs";

function unitedStatesUrl(bioguide) {
  return `https://unitedstates.github.io/images/congress/450x550/${bioguide}.jpg`;
}

function bioguideUrl(bioguide) {
  return `https://bioguide.congress.gov/bioguide/photo/${bioguide[0]}/${bioguide}.jpg`;
}

async function download(http, url) {
  try {
    const buf = await http.buffer(url);
    if (buf.length < 1000 || buf[0] !== 0xff) return null;
    return buf;
  } catch (error) {
    if (String(error).includes("stopped")) throw error;
    return null;
  }
}

function officialRecord(person, sourceUrl, rendered, today) {
  return {
    name: person.name,
    state: person.state,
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
    identity: {
      method: "bioguide",
      bioguide: person.bioguide,
      fecIds: person.fecIds,
      evidence: [sourceUrl, `bioguide:${person.bioguide}`],
    },
  };
}

export async function syncCongress(root, http, store, people, options = {}) {
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const gaps = [];
  const ids = options.ids;
  for (const person of people) {
    if (ids && !ids.has(person.bioguide) && !person.fecIds.some((id) => ids.has(id))) continue;
    if (store.photos[person.bioguide]?.locked) {
      for (const fec of person.fecIds) store.aliases[fec] = person.bioguide;
      continue;
    }
    const primary = unitedStatesUrl(person.bioguide);
    const fallback = bioguideUrl(person.bioguide);
    let sourceUrl = primary;
    let buf = await download(http, primary);
    if (!buf) {
      sourceUrl = fallback;
      buf = await download(http, fallback);
    }
    if (!buf) {
      gaps.push({ key: person.bioguide, name: person.name, state: person.state, reason: "no official portrait" });
      continue;
    }
    const rendered = await renderPortrait(buf, person.bioguide, options.quality ?? 72, null, true);
    if (!rendered) {
      gaps.push({ key: person.bioguide, name: person.name, state: person.state, reason: "portrait too small" });
      continue;
    }
    if (!options.dryRun) writePortrait(root, rendered);
    mergeRecord(store, person.bioguide, officialRecord(person, sourceUrl, rendered, today), person.fecIds);
  }
  return gaps;
}
