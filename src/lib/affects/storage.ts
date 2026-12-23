import { AFFECTS_KEY, AFFECTS_TTL_MS, AREA_KINDS, DETAIL_KEYS, DETAIL_OPTIONS, type AffectsPlace, type AffectsSaved, type Area, type AreaKind, type Household } from "./types";

function isArea(value: unknown): value is Area {
  if (!value || typeof value !== "object") return false;
  const row = value as Area;
  return typeof row.id === "string" && typeof row.name === "string" && (row.number == null || typeof row.number === "string") && (row.href == null || typeof row.href === "string");
}

function isPlace(value: unknown): value is AffectsPlace {
  if (!value || typeof value !== "object") return false;
  const place = value as AffectsPlace;
  if (typeof place.zip !== "string" || typeof place.state !== "string") return false;
  if (place.precision !== "zip" && place.precision !== "address") return false;
  if (!place.areas || typeof place.areas !== "object" || !Array.isArray(place.missing)) return false;
  for (const kind of AREA_KINDS) {
    const rows = place.areas[kind];
    if (!Array.isArray(rows) || !rows.every(isArea)) return false;
  }
  return place.missing.every((kind): kind is AreaKind => AREA_KINDS.includes(kind as AreaKind));
}

function isHousehold(value: unknown): value is Household {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const household = value as Record<string, unknown>;
  for (const [key, item] of Object.entries(household)) {
    if (!DETAIL_KEYS.includes(key as (typeof DETAIL_KEYS)[number])) return false;
    if (typeof item !== "string") return false;
    const allowed = DETAIL_OPTIONS[key as (typeof DETAIL_KEYS)[number]].some((option) => option.value === item && item !== "");
    if (!allowed) return false;
  }
  return true;
}

function dropAffects(store: Pick<Storage, "removeItem">) {
  try {
    store.removeItem(AFFECTS_KEY);
  } catch {
  }
}

function browserStore(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function isEmptySave(place: AffectsPlace | null, household: Household): boolean {
  return place == null && !Object.values(household).some(Boolean);
}

export function readAffects(now = Date.now(), store: Pick<Storage, "getItem" | "removeItem"> | null = browserStore()): AffectsSaved | null {
  if (!store) return null;
  try {
    const raw = store.getItem(AFFECTS_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as AffectsSaved;
    if (!value || value.v !== 1 || typeof value.t !== "number" || now - value.t >= AFFECTS_TTL_MS) {
      dropAffects(store);
      return null;
    }
    if (value.place != null && !isPlace(value.place)) {
      dropAffects(store);
      return null;
    }
    if (!isHousehold(value.household ?? {})) {
      dropAffects(store);
      return null;
    }
    return { v: 1, t: value.t, place: value.place ?? null, household: value.household ?? {} };
  } catch {
    dropAffects(store);
    return null;
  }
}

export function writeAffects(saved: Omit<AffectsSaved, "v" | "t"> & { t?: number }, store: Pick<Storage, "setItem" | "removeItem"> | null = browserStore()): void {
  if (!store) return;
  if (isEmptySave(saved.place, saved.household)) {
    dropAffects(store);
    return;
  }
  const payload: AffectsSaved = { v: 1, t: saved.t ?? Date.now(), place: saved.place, household: saved.household };
  try {
    store.setItem(AFFECTS_KEY, JSON.stringify(payload));
  } catch {
  }
}

export function clearAffects(store: Pick<Storage, "removeItem"> | null = browserStore()): void {
  if (!store) return;
  try {
    store.removeItem(AFFECTS_KEY);
  } catch {
  }
}
