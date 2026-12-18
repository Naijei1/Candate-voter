import { isPostalState } from "../data/states";
import { normalizeZip } from "../lookup/zip-view";

export function postalFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const value = params.get("state")?.trim().toUpperCase() ?? "";
  return isPostalState(value) ? value : null;
}

export function searchWithState(search: string, postal: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.set("state", postal.trim().toUpperCase());
  params.delete("zip");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function highlightedPostal(urlPostal: string | null, remembered: string | null): string | null {
  return urlPostal ?? remembered;
}

export function nextRememberedPostal(
  urlPostal: string | null,
  urlZip: string | null,
  remembered: string | null,
): string | null {
  if (urlPostal && urlZip) return urlPostal;
  if (urlPostal) return null;
  return remembered;
}

export function zipFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return normalizeZip(params.get("zip") ?? "");
}

export function searchWithZip(search: string, postal: string, zip: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const code = postal.trim().toUpperCase();
  const normalized = normalizeZip(zip);
  if (!isPostalState(code) || !normalized) return search.startsWith("?") || search === "" ? search : `?${search}`;
  params.set("state", code);
  params.set("zip", normalized);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export type MapContext = {
  year?: number | string | null;
  state?: string | null;
  zip?: string | null;
};

export function withPreservedQuery(path: string, query: MapContext): string {
  const params = new URLSearchParams();
  const year = query.year == null ? "" : String(query.year).trim();
  if (/^\d{4}$/.test(year)) params.set("year", year);
  const state = query.state?.trim().toUpperCase() ?? "";
  if (isPostalState(state)) params.set("state", state);
  const zip = normalizeZip(query.zip ?? "");
  if (zip && isPostalState(state)) params.set("zip", zip);
  const hashAt = path.indexOf("#");
  const hash = hashAt >= 0 ? path.slice(hashAt) : "";
  const base = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const serialized = params.toString();
  return serialized ? `${base}?${serialized}${hash}` : `${base}${hash}`;
}

export function mapHomeHref(query: MapContext): string {
  return withPreservedQuery("/", query);
}

export function searchWithoutState(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.delete("state");
  params.delete("zip");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function yearNavigationHref(pathname: string, search: string, year: number): string {
  if (pathname !== "/") return `/?year=${encodeURIComponent(String(year))}`;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.set("year", String(year));
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
