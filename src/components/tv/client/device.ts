"use client";

import { followTarget } from "@/lib/users/follow-keys";
import type { FollowType } from "@/lib/users/follows";

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    const value = JSON.parse(raw) as T;
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

export type Place = { c: string; d: number[]; t: number };

const PLACE_TTL = 90 * 864e5;
export const PLACE_EVENT = "tv:place";

export function readPlace(): Place | null {
  const place = readJson<Place | null>("tv-place", null);
  if (!place || !place.c || !Array.isArray(place.d) || Date.now() - place.t >= PLACE_TTL) return null;
  return place;
}

export function savePlace(county: string, districts: number[]) {
  writeJson("tv-place", { c: county, d: districts, t: Date.now() });
  window.dispatchEvent(new Event(PLACE_EVENT));
}

export function placeName(place: Place): string {
  const label = place.d.length > 1 ? `Districts ${place.d.join(" and ")}` : `District ${place.d[0]}`;
  return `${place.c} County, ${label}`;
}

export function placeHref(place: Place | null): string {
  return place ? `/ballot?county=${encodeURIComponent(place.c)}` : "/ballot";
}

export const SAVED_EVENT = "tv:saved";

export function savedKeys(): string[] {
  const keys = readJson<unknown>("tv-saved", []);
  return Array.isArray(keys) ? keys.filter((key): key is string => typeof key === "string") : [];
}

export function savedNames(): Record<string, string> {
  return readJson<Record<string, string>>("tv-saved-names", {});
}

export function savedTargets() {
  const types = readJson<Record<string, FollowType>>("tv-saved-types", {});
  return savedKeys().map((key) => followTarget(key, types[key]));
}

export function setSaved(key: string, label: string, type: FollowType, on: boolean) {
  const keys = savedKeys().filter((item) => item !== key);
  const names = { ...savedNames() };
  const types = { ...readJson<Record<string, FollowType>>("tv-saved-types", {}) };
  if (on) {
    keys.push(key);
    names[key] = label;
    types[key] = type;
  } else {
    delete names[key];
    delete types[key];
  }
  writeJson("tv-saved-types", types);
  writeJson("tv-saved-names", names);
  writeJson("tv-saved", keys);
  window.dispatchEvent(new Event(SAVED_EVENT));
}

export function clearSavedKey(key: string) {
  const keys = savedKeys().filter((item) => item !== key);
  const types = { ...readJson<Record<string, FollowType>>("tv-saved-types", {}) };
  delete types[key];
  writeJson("tv-saved-types", types);
  writeJson("tv-saved", keys);
  window.dispatchEvent(new Event(SAVED_EVENT));
}

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("tv:toast", { detail: message }));
}

export type ReportTarget = { candidateId?: string; page?: string };

export function openReport(target: ReportTarget = {}) {
  window.dispatchEvent(new CustomEvent("tv:report", { detail: target }));
}
