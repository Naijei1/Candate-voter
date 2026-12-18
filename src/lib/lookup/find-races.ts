"use server";

import { headers } from "next/headers";
import { originFromHost } from "@/lib/api/public-origin";
import { zipLookupBody } from "@/lib/api/zip-lookup";
import { createDynamoRepository } from "@/lib/data/repository";
import { visibleRaces } from "@/lib/data/view";
import { censusZipDistricts } from "@/lib/geo/zip-districts";
import { requestZipLookup } from "@/lib/lookup/zip-request";
import { normalizeZip, type ZipLookupResult } from "@/lib/lookup/zip-view";
import type { Race } from "@/lib/types";

async function bestEffortCycleRaces(year: number): Promise<Race[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const stored = await Promise.race([
      createDynamoRepository().listRacesByCycle(year),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("ZIP race read timed out")), 1500);
      }),
    ]);
    return visibleRaces(stored);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function findRacesByZip(zip: string, year: number): Promise<ZipLookupResult> {
  if (!process.env.CANDATE_API_KEY?.trim()) {
    const code = typeof zip === "string" && normalizeZip(zip);
    if (!code || !Number.isInteger(year) || year < 1980 || year > 2100) {
      return { ok: false, reason: "bad_request", message: null };
    }
    try {
      const hit = await censusZipDistricts(code);
      if (!hit) return { ok: false, reason: "not_found", message: null };
      const races = await bestEffortCycleRaces(year);
      return { ok: true, payload: zipLookupBody({ zip: code, year, hit, races }) };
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
