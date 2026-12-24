import storeData from "../../data/candidate-photos.json";
import reviewData from "../../data/photo-reviews.json";
import statewide from "../data/ky-statewide.json";
import governorsData from "../../data/us-governors.json";

export type LicenseId = "Public domain" | "CC0" | "CC BY 2.0" | "CC BY 2.5" | "CC BY 3.0" | "CC BY 4.0" | "CC BY-SA 2.0" | "CC BY-SA 2.5" | "CC BY-SA 3.0" | "CC BY-SA 4.0";
export type PhotoIdentity = { method: "bioguide" | "fec-id" | "name-state-role" | "office" | "reviewed" | "curated"; bioguide?: string; fecIds?: string[]; fecName?: string; wikidata?: string; officeIds?: string[]; evidence: string[]; };
export type PhotoRecord = { name: string; state: string; src: string | null; small: string; credit: string; author: string; license: LicenseId; licenseUrl: string | null; sourceUrl: string; imageSourceUrl: string | null; sourceHash: string | null; sourceDate: string; changes: string | null; locked?: true; permission?: { grantedBy: string; grantedOn: string; evidence: string }; identity: PhotoIdentity; crop?: string; };
export type PhotoRow = { src: string; small: string; name: string; credit: string; sourceUrl: string; license: string; licenseUrl: string | null; changes: string | null; author: string; crop?: string; };
export type PhotoCredit = { key: string; name: string; author: string; license: string; licenseUrl: string | null; changes: string | null; url: string; extraUrl?: string };
export type PhotoReview = { decision: "approve" | "reject"; wikidata?: string; file?: string; reason: string; evidence: string[]; reviewedBy: string; reviewedOn: string; crop?: { left: number; top: number; width: number; height: number }; };
type PhotoStore = { version: 1; photos: Record<string, PhotoRecord>; aliases: Record<string, string>; };

const store = storeData as PhotoStore;
const reviews = reviewData as Record<string, PhotoReview>;
const officers = statewide.officers as Array<{ id: string; name: string; office: string }>;
const senators = statewide.senators as Array<{ id: string; name: string; office: string }>;
const governors = governorsData.governors as Array<{ state: string; name: string }>;

export function sameOfficeName(left: string, right: string): boolean {
  return left.trim().replace(/\s+/g, " ").toLowerCase() === right.trim().replace(/\s+/g, " ").toLowerCase();
}

function sameName(left: string, right: string): boolean {
  return sameOfficeName(left, right);
}

const PHOTO_SUFFIX = new Set(["jr", "sr", "ii", "iii", "iv", "v", "2nd", "3rd"]);
const PHOTO_NICK: Record<string, string[]> = {
  abe: ["abraham"], andy: ["andrew"], ben: ["benjamin"], bill: ["william"], billy: ["william"], bob: ["robert"], bobby: ["robert"],
  chris: ["christopher", "christian", "christine", "christina"], dan: ["daniel"], danny: ["daniel"], dave: ["david"], dick: ["richard"],
  ed: ["edward", "edwin"], eddie: ["edward"], fred: ["frederick", "fredrick"], hal: ["harold"], jack: ["john"], jake: ["jacob"],
  jim: ["james"], jimmy: ["james"], joe: ["joseph"], johnny: ["john"], jon: ["jonathan", "john"], kate: ["katherine", "catherine"],
  kathy: ["katherine", "catherine"], liz: ["elizabeth"], matt: ["matthew"], meg: ["margaret"], mike: ["michael"], nancy: ["ann", "anne"],
  peggy: ["margaret"], nick: ["nicholas"], pat: ["patrick", "patricia"], rick: ["richard"], rob: ["robert"], sam: ["samuel", "samantha"],
  steve: ["steven", "stephen"], sue: ["susan", "suzanne"], ted: ["edward", "theodore"], tim: ["timothy"], tom: ["thomas"],
  tony: ["anthony"], will: ["william"], billie: ["william"], becky: ["rebecca"], jen: ["jennifer"], jenny: ["jennifer"],
  alex: ["alexander", "alexandra"], sandy: ["sandra"], vicky: ["victoria"], kim: ["kimberly"],
};

function foldPhotoName(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function photoTokens(value: string): string[] {
  return foldPhotoName(value).split(" ").filter(Boolean);
}

function photoSuffix(parts: string[]): string | null {
  const last = parts.at(-1);
  return last && PHOTO_SUFFIX.has(last) ? last : null;
}

function stripPhotoSuffix(parts: string[]): string[] {
  return photoSuffix(parts) ? parts.slice(0, -1) : parts;
}

function parsePhotoName(value: string): { first: string; middle: string[]; last: string; suffix: string | null; given: string[] } {
  const raw = value.trim();
  const comma = raw.indexOf(",");
  if (comma >= 0) {
    const lastParts = stripPhotoSuffix(photoTokens(raw.slice(0, comma)));
    const given = stripPhotoSuffix(photoTokens(raw.slice(comma + 1)));
    return { first: given[0] ?? "", middle: given.slice(1), last: lastParts.join(" "), suffix: photoSuffix(photoTokens(raw.slice(0, comma))) ?? photoSuffix(photoTokens(raw.slice(comma + 1))), given };
  }
  const parts = photoTokens(raw);
  const suffix = photoSuffix(parts);
  const clean = stripPhotoSuffix(parts);
  if (!clean.length) return { first: "", middle: [], last: "", suffix, given: [] };
  if (clean.length === 1) return { first: clean[0], middle: [], last: clean[0], suffix, given: [clean[0]] };
  return { first: clean[0], middle: clean.slice(1, -1), last: clean.at(-1) ?? "", suffix, given: clean.slice(0, -1) };
}

function nickPhotoMatch(left: string, right: string): boolean {
  if (!left || !right) return false;
  if (left === right) return true;
  const a = PHOTO_NICK[left] ?? [];
  const b = PHOTO_NICK[right] ?? [];
  return a.includes(right) || b.includes(left) || a.some((item) => b.includes(item));
}

function photoFirstAlign(left: { first: string; given: string[] }, right: { first: string; given: string[] }): boolean {
  if (!left.first || !right.first) return false;
  if (left.first === right.first) return true;
  if (left.given.includes(right.first) || right.given.includes(left.first)) return true;
  if (nickPhotoMatch(left.first, right.first)) return true;
  return left.given.some((part) => nickPhotoMatch(part, right.first)) || right.given.some((part) => nickPhotoMatch(part, left.first));
}

function photoInitials(parts: string[]): string[] {
  return parts.flatMap((part) => (part.length === 1 ? [part] : part ? [part[0]] : []));
}

function photoNamesAlign(leftName: string, rightName: string): boolean {
  const left = parsePhotoName(leftName);
  const right = parsePhotoName(rightName);
  if (!left.last || !right.last) return false;
  if (left.last !== right.last && !left.last.endsWith(` ${right.last}`) && !right.last.endsWith(` ${left.last}`)) return false;
  if (!photoFirstAlign(left, right)) return false;
  const leftMid = photoInitials(left.middle);
  const rightMid = photoInitials(right.middle);
  if (leftMid.length && rightMid.length && leftMid[0] !== rightMid[0]) return false;
  if (left.suffix && right.suffix && left.suffix !== right.suffix) return false;
  return true;
}

export function samePhotoName(left: string, right: string): boolean {
  if (!foldPhotoName(left) || !foldPhotoName(right)) return false;
  return photoNamesAlign(left, right) || photoNamesAlign(right, left);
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

function officeKey(id: string): boolean {
  return /^(gov-|ky-)/.test(id);
}

function officeOk(id: string, row: PhotoRecord, name?: string): boolean {
  const canon = keyFor(id);
  if (!officeKey(canon) && !officeKey(id)) return true;
  const holder = officeHolder(canon) ?? officeHolder(id);
  if (!holder || !sameName(row.name, holder)) return false;
  return name == null || sameName(holder, name);
}

function asRow(row: PhotoRecord): PhotoRow | null {
  const src = row.src ?? row.small;
  if (!src) return null;
  return { src, small: row.small, name: row.name, credit: row.credit, sourceUrl: row.sourceUrl, license: row.license, licenseUrl: row.licenseUrl, changes: row.changes, author: row.author, ...(row.crop ? { crop: row.crop } : {}) };
}

export function photoForId(id: string): PhotoRecord | null {
  const row = recordFor(id);
  if (!row || !officeOk(id, row)) return null;
  return row;
}

export function photoForMember(member: { bioguide: string; fecIds: readonly string[] }): PhotoRecord | null {
  return photoForId(member.bioguide) ?? member.fecIds.map((id) => photoForId(id)).find((row) => row != null) ?? null;
}

export function incomingPhotoKey(seat: { state: string; office: string; district: number | null; senateClass: number | null }): string {
  if (seat.office === "senate") return `inc120-${seat.state}-senate-${seat.senateClass ?? 0}`;
  return `inc120-${seat.state}-house-${String(seat.district ?? 0).padStart(2, "0")}`;
}

export function photoForIncomingSeat(seat: { name: string | null; status: string; bioguide: string | null; state: string; office: string; district: number | null; senateClass: number | null }): PhotoRecord | null {
  if (!seat.name || seat.status === "pending") return null;
  if (seat.bioguide) {
    const byBio = photoForId(seat.bioguide);
    if (byBio) return byBio;
  }
  const row = photoForId(incomingPhotoKey(seat));
  return row && samePhotoName(row.name, seat.name) ? row : null;
}

export function photoForOffice(id: string, name: string): PhotoRecord | null {
  const row = recordFor(id);
  if (!row || !sameName(row.name, name) || !officeOk(id, row, name)) return null;
  return row;
}

function creditName(key: string, photo: PhotoRecord): string {
  const officer = officers.find((row) => row.id === key);
  if (officer) return `${photo.name}, ${officer.office}`;
  const senator = senators.find((row) => row.id === key);
  if (senator) return `${photo.name}, ${senator.office}`;
  if (key.startsWith("gov-") || key === "ky-governor") return `${photo.name}, Governor`;
  return photo.name;
}

export function photoCredits(): PhotoCredit[] {
  const rows: PhotoCredit[] = [];
  let official = 0;
  for (const [key, photo] of Object.entries(store.photos).sort(([a], [b]) => a.localeCompare(b))) {
    const grouped = photo.identity.method === "bioguide" && !photo.locked && photo.license === "Public domain";
    if (grouped) {
      official += 1;
      continue;
    }
    rows.push({ key, name: creditName(key, photo), author: photo.author, license: photo.license, licenseUrl: photo.licenseUrl, changes: photo.changes, url: photo.sourceUrl });
  }
  if (official) {
    rows.push({ key: "congress-portraits", name: "Official portraits of members of Congress", author: "Biographical Directory of the U.S. Congress", license: "Public domain", licenseUrl: null, changes: "Cropped and resized", url: "https://unitedstates.github.io/images/", extraUrl: "https://bioguide.congress.gov/" });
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
