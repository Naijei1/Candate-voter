"use server";
import { countySlug } from "../client-core";
import { loadGovernments, websiteHref, type LoadedState } from "../officials";
import { censusAddressPlaces, censusZipPlaces } from "./census";
import type { AffectsPlace, Area, AreaKind, PlaceResult } from "./types";

function zipCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null;
  return trimmed.slice(0, 5);
}

function directoryName(kind: AreaKind, censusName: string): string | null {
  if (kind === "county") return `COUNTY OF ${censusName.replace(/ County$/i, "").toUpperCase()}`;
  if (kind === "city") return `CITY OF ${censusName.replace(/ city$/i, "").toUpperCase()}`;
  if (kind === "school") return censusName.toUpperCase().replace(/\bCOUNTY\b/g, "CO").replace(/\bSCHOOL DISTRICT\b/g, "SCH DIST");
  return null;
}

function matchHref(state: LoadedState, kind: AreaKind, area: Area, countyName: string | null): string | undefined {
  const want = directoryName(kind, area.name);
  if (!want) return undefined;
  const category = kind === "county" ? "county" : kind === "city" ? "municipal" : "school";
  const catIndex = state.file.categories.indexOf(category as (typeof state.file.categories)[number]);
  const countyIndex = countyName ? state.file.counties.indexOf(countyName) : -1;
  const hits = state.file.rows.filter((row) => {
    if (row[0] !== want || row[2] !== catIndex) return false;
    if (kind !== "county" && countyIndex >= 0 && row[1] !== countyIndex) return false;
    return true;
  });
  if (hits.length !== 1) return undefined;
  const site = hits[0]?.[6];
  return site ? websiteHref(site) ?? undefined : undefined;
}

export async function linkAffectsPlace(place: AffectsPlace): Promise<AffectsPlace> {
  if (place.state !== "KY") return place;
  const loaded = await loadGovernments("KY");
  if (!loaded) return place;
  const county = place.areas.county.length === 1 ? place.areas.county[0] : null;
  const countyRecord = county ? `${county.name.replace(/ County$/i, "")} County` : null;
  const areas = { ...place.areas };
  (["county", "city", "school"] as AreaKind[]).forEach((kind) => {
    if (areas[kind].length !== 1) return;
    const href = matchHref(loaded, kind, areas[kind][0]!, countyRecord);
    if (href) areas[kind] = [{ ...areas[kind][0]!, href }];
  });
  return { ...place, areas };
}

export async function resolveAffectsPlace(input: { zip: string; street?: string }): Promise<PlaceResult> {
  const zip = typeof input?.zip === "string" ? zipCode(input.zip) : null;
  if (!zip) return { ok: false, reason: "invalid" };
  const street = typeof input.street === "string" ? input.street.trim().slice(0, 120) : "";
  try {
    const zipPlace = await censusZipPlaces(zip);
    if (!zipPlace) return { ok: false, reason: "not-found" };
    if (!street) return { ok: true, place: await linkAffectsPlace(zipPlace) };
    const address = await censusAddressPlaces(street, zip);
    if (address.ok) return { ok: true, place: await linkAffectsPlace(address.place) };
    const note = address.reason === "ambiguous" ? "address-ambiguous" : address.reason === "unavailable" ? "address-unavailable" : "address-not-found";
    return { ok: true, place: await linkAffectsPlace(zipPlace), note };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function countyPageHref(countyName: string): Promise<string | null> {
  const name = countyName.replace(/ County$/i, "").trim();
  return name ? `/local/${countySlug(name)}` : null;
}
