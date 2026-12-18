"use server";

import { headers } from "next/headers";
import { originFromHost } from "@/lib/api/public-origin";
import { requestZipLookup } from "@/lib/lookup/zip-request";
import { zipLookupBody } from "@/lib/api/zip-lookup";
import { censusZipDistricts } from "@/lib/geo/zip-districts";
import { normalizeZip, type ZipLookupResult } from "@/lib/lookup/zip-view";

export async function findRacesByZip(zip: string, year: number): Promise<ZipLookupResult> {
  if (!process.env.CANDATE_API_KEY?.trim()) {
    const code = typeof zip === "string" && normalizeZip(zip);
    if (!code || !Number.isInteger(year) || year < 1980 || year > 2100) {
      return { ok: false, reason: "bad_request", message: null };
    }
    try {
      const hit = await censusZipDistricts(code);
      if (!hit) return { ok: false, reason: "not_found", message: null };
      return { ok: true, payload: zipLookupBody({ zip: code, year, hit, races: [] }) };
    } catch {
      return { ok: false, reason: "unavailable", message: null };
    }
  }
  const incoming = await headers();
  const origin = originFromHost({
    host: incoming.get("x-forwarded-host") ?? incoming.get("host"),
    proto: incoming.get("x-forwarded-proto"),
  });
  return requestZipLookup({ zip, year, origin });
}
