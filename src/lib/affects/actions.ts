"use server";
import { censusAddressPlaces, censusZipPlaces } from "./census";
import { linkAffectsPlace } from "./links";
import type { PlaceResult } from "./types";

function zipCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null;
  return trimmed.slice(0, 5);
}

function addressNote(reason: "not-found" | "ambiguous" | "unavailable"): "address-not-found" | "address-ambiguous" | "address-unavailable" {
  if (reason === "ambiguous") return "address-ambiguous";
  if (reason === "unavailable") return "address-unavailable";
  return "address-not-found";
}

export async function resolveAffectsPlace(input: { zip: string; street?: string }): Promise<PlaceResult> {
  const zip = typeof input?.zip === "string" ? zipCode(input.zip) : null;
  if (!zip) return { ok: false, reason: "invalid" };
  const street = typeof input.street === "string" ? input.street.trim().slice(0, 120) : "";
  if (street) {
    const address = await censusAddressPlaces(street, zip);
    if (address.ok) return { ok: true, place: await linkAffectsPlace(address.place) };
    try {
      const zipPlace = await censusZipPlaces(zip);
      if (!zipPlace) return { ok: false, reason: "not-found" };
      return { ok: true, place: await linkAffectsPlace(zipPlace), note: addressNote(address.reason) };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }
  try {
    const zipPlace = await censusZipPlaces(zip);
    if (!zipPlace) return { ok: false, reason: "not-found" };
    return { ok: true, place: await linkAffectsPlace(zipPlace) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
