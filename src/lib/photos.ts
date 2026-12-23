import storeData from "../../data/candidate-photos.json";
import reviewData from "../../data/photo-reviews.json";
import statewide from "../data/ky-statewide.json";
import governorsData from "../../data/us-governors.json";

export type LicenseId = "Public domain" | "CC0" | "CC BY 3.0" | "CC BY-SA 3.0" | "CC BY-SA 4.0";
export type PhotoIdentity = { method: "bioguide" | "fec-id" | "name-state-role" | "office" | "reviewed" | "curated"; bioguide?: string; fecIds?: string[]; fecName?: string; wikidata?: string; officeIds?: string[]; evidence: string[]; };
export type PhotoRecord = { name: string; state: string; src: string | null; small: string; credit: string; author: string; license: string; licenseUrl: string | null; sourceUrl: string; imageSourceUrl: string | null; sourceHash: string | null; sourceDate: string; changes: string | null; locked?: true; permission?: { grantedBy: string; grantedOn: string; evidence: string }; identity: PhotoIdentity; crop?: string; };
export type PhotoRow = { src: string; small: string; name: string; credit: string; sourceUrl: string; license: string; author: string; crop?: string; };
export type PhotoReview = { decision: "approve" | "reject"; wikidata?: string; file?: string; reason: string; evidence: string[]; reviewedBy: string; reviewedOn: string; crop?: { left: number; top: number; width: number; height: number }; };
type PhotoStore = { version: 1; photos: Record<string, PhotoRecord>; aliases: Record<string, string>; };

const store = storeData as PhotoStore;
const reviews = reviewData as Record<string, PhotoReview>;
const officers = statewide.officers as Array<{ id: string; name: string }>;
const senators = statewide.senators as Array<{ id: string; name: string }>;
const governors = governorsData.governors as Array<{ state: string; name: string }>;

function sameName(left: string, right: string): boolean {
  return left.trim().replace(/\s+/g, " ").toLowerCase() === right.trim().replace(/\s+/g, " ").toLowerCase();
}

function keyFor(id: string): string {
  return store.aliases[id] ?? id;
}

function recordFor(id: string): PhotoRecord | null {
  return store.photos[keyFor(id)] ?? null;
}

function officeHolder(id: string): string | null {
  const officer = officers.find((row) => row.id === id);
  if (officer) return officer.name;
  const senator = senators.find((row) => row.id === id);
  if (senator) return senator.name;
  const gov = /^gov-([A-Z]{2})$/.exec(id);
  if (!gov) return null;
  return governors.find((row) => row.state === gov[1])?.name ?? null;
}

function officeOk(id: string, row: PhotoRecord, name?: string): boolean {
  if (row.identity.method !== "office") return true;
  const holder = officeHolder(keyFor(id)) ?? officeHolder(id);
  if (!holder || !sameName(row.name, holder)) return false;
  return name == null || sameName(holder, name);
}

function asRow(row: PhotoRecord): PhotoRow | null {
  const src = row.src ?? row.small;
  if (!src) return null;
  return { src, small: row.small, name: row.name, credit: row.credit, sourceUrl: row.sourceUrl, license: row.license, author: row.author, ...(row.crop ? { crop: row.crop } : {}) };
}

export function photoForId(id: string): PhotoRecord | null {
  const row = recordFor(id);
  if (!row || !officeOk(id, row)) return null;
  return row;
}

export function photoForMember(member: { bioguide: string; fecIds: readonly string[] }): PhotoRecord | null {
  return photoForId(member.bioguide) ?? member.fecIds.map((id) => photoForId(id)).find((row) => row != null) ?? null;
}

export function photoForOffice(id: string, name: string): PhotoRecord | null {
  const row = recordFor(id);
  if (!row || !sameName(row.name, name) || !officeOk(id, row, name)) return null;
  return row;
}

export function photoCredits(): Array<{ key: string; name: string; author: string; license: string; url: string }> {
  const rows: Array<{ key: string; name: string; author: string; license: string; url: string }> = [];
  let official = 0;
  for (const [key, photo] of Object.entries(store.photos).sort(([a], [b]) => a.localeCompare(b))) {
    const grouped = photo.identity.method === "bioguide" && !photo.locked && photo.license === "Public domain";
    if (grouped) {
      official += 1;
      continue;
    }
    rows.push({ key, name: photo.name, author: photo.author, license: photo.license, url: photo.sourceUrl });
  }
  if (official) {
    rows.push({ key: "congress-portraits", name: "Official portraits of members of Congress", author: "Biographical Directory of the U.S. Congress", license: "Public domain", url: "https://unitedstates.github.io/images/" });
    rows.push({ key: "bioguide-portraits", name: "Biographical Directory of the U.S. Congress portraits", author: "Biographical Directory of the U.S. Congress", license: "Public domain", url: "https://bioguide.congress.gov/" });
  }
  return rows;
}

export function portraitFor(candidateId: string): PhotoRow | null {
  const row = photoForId(candidateId);
  return row ? asRow(row) : null;
}

export function allPortraits(): Array<[string, PhotoRow]> {
  return Object.keys(store.photos).sort().flatMap((key) => {
    const row = portraitFor(key);
    return row ? [[key, row] as [string, PhotoRow]] : [];
  });
}

export function photoReviews(): Record<string, PhotoReview> {
  return reviews;
}
