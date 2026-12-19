export const AWAITING_CONTENT = "Awaiting content"; export const COPY_FIELDS = [ "mission", "founderBio", "ownership", "funding", "affiliations", "editorialStandards", "correctionsPolicy", "contactMethod", ] as const; type CopyField = (typeof COPY_FIELDS)[number];
export type SiteCopy = Record<CopyField, string | null> & { logoKey: string | null; heroKey: string | null; founderKey: string | null; updatedAt: string | null; updatedBy: string | null; };
export const COPY_LABELS: Record<CopyField, string> = { mission: "Mission", founderBio: "Founder bio", ownership: "Ownership", funding: "Funding", affiliations: "Affiliations", editorialStandards: "Editorial standards", correctionsPolicy: "Corrections policy", contactMethod: "Contact method" }; const MAX_COPY = 2000;
export function emptySiteCopy(): SiteCopy { return { mission: null, founderBio: null, ownership: null, funding: null, affiliations: null, editorialStandards: null, correctionsPolicy: null, contactMethod: null, logoKey: null, heroKey: null, founderKey: null, updatedAt: null, updatedBy: null }; }
export function publishedCopy(value: string | null | undefined): string | null { const text = value?.trim() ?? ""; return text ? text : null; }
export function readCopyField(value: unknown): string | null { if (typeof value !== "string") return null; const text = value.trim(); if (!text || text.length > MAX_COPY) return null; return text; }

export function copyFromItem(item: Record<string, unknown> | null): SiteCopy { const copy = emptySiteCopy(); if (!item) return copy; for (const field of COPY_FIELDS) copy[field] = publishedCopy(typeof item[field] === "string" ? item[field] : null); copy.logoKey = mediaKey(item.logoKey); copy.heroKey = mediaKey(item.heroKey);
  copy.founderKey = mediaKey(item.founderKey); copy.updatedAt = typeof item.updatedAt === "string" ? item.updatedAt : null; copy.updatedBy = typeof item.updatedBy === "string" ? item.updatedBy : null; return copy; }
function mediaKey(value: unknown): string | null { if (typeof value !== "string") return null; if (!value.startsWith("brand/") || value.includes("..")) return null; return value; }
export type MediaSlot = "logo" | "hero" | "founder"; const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }; export const MAX_MEDIA_BYTES = 2_000_000;
export function parseMediaSlot(value: unknown): MediaSlot | null { if (value === "logo" || value === "hero" || value === "founder") return value; return null; }
export function extensionForType(contentType: string): string | null { return TYPES[contentType] ?? null; }
export function isBrandKey(slot: MediaSlot, key: string): boolean { return key.startsWith(`brand/${slot}/`) && !key.includes("..") && key.length < 180; }

export function clampCrop(input: { width: number; height: number; x: number; y: number; size: number; }): { x: number; y: number; size: number } { const limit = Math.max(1, Math.min(input.width, input.height)); const size = Math.min(Math.max(1, Math.floor(input.size)), limit);
  const x = Math.min(Math.max(0, Math.floor(input.x)), Math.max(0, input.width - size)); const y = Math.min(Math.max(0, Math.floor(input.y)), Math.max(0, input.height - size)); return { x, y, size }; }
