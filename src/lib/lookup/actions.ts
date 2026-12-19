"use server";
import { headers } from "next/headers";
import { originFromHost, zipLookupBody } from "@/lib/api/http";
import { createDynamoRepository, loadStoredRaces } from "@/lib/data/repository";
import { censusZipDistricts } from "@/lib/geo/zip-districts";
import { requestZipLookup } from "@/lib/api/handlers";
import { normalizeZip, type ZipLookupResult } from "@/lib/lookup/zip-view";
import { type Race } from "@/lib/types";
import { outlineMap } from "@/lib/geo/index";
import { isStateCode, stateConfig } from "@/lib/states";
import { federalRecordsFor } from "@/lib/tv/view";

async function bestEffortCycleRaces(year: number): Promise<Race[]> { let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([ loadStoredRaces(createDynamoRepository(), [year]), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("ZIP race read timed out")), 1500); }), ]); } catch { return []; } finally {
    clearTimeout(timer); } }

export async function findRacesByZip(zip: string, year: number): Promise<ZipLookupResult> { if (!process.env.CANDATE_API_KEY?.trim()) { const code = typeof zip === "string" && normalizeZip(zip);
    if (!code || !Number.isInteger(year) || year < 1980 || year > 2100) { return { ok: false, reason: "bad_request", message: null }; } try { const hit = await censusZipDistricts(code);
      if (!hit) return { ok: false, reason: "not_found", message: null }; const races = await bestEffortCycleRaces(year); return { ok: true, payload: zipLookupBody({ zip: code, year, hit, races }) };
    } catch { return { ok: false, reason: "unavailable", message: null }; } } const incoming = await headers();
  const origin = originFromHost({ host: incoming.get("x-forwarded-host") ?? incoming.get("host"), proto: incoming.get("x-forwarded-proto") }); return requestZipLookup({ zip, year, origin }); }

export async function districtMapFor(code: string) { if (typeof code !== "string" || !isStateCode(code)) return null; const state = stateConfig(code); if (!state.enabled) return null;
  const map = outlineMap(code); if (!map.districts.length) return null; const records = await federalRecordsFor(state);
  return { viewBox: map.viewBox, districts: map.districts.map(({ district, d, labelX, labelY, bboxW, bboxH, viewWidth, viewHeight }) => {
      const race = records.status === "ok" ? records.races.find((row) => row.office === "house" && row.district === district) : undefined;
      return { district, d, labelX, labelY, labeled: map.count <= 8 || (bboxW >= viewWidth * 0.05 && bboxH >= viewHeight * 0.05), raceId: race?.raceId, candidates: race?.candidates.map(({ id, name, party }) => ({ id, name, party })) ?? [] };
    }) }; }
const COORDINATES = "https://geocoding.geo.census.gov/geocoder/geographies/coordinates";

export async function districtFromPoint(input: { latitude: number; longitude: number; }): Promise<{ ok: true; district: string } | { ok: false; message: string }> {
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) { return { ok: false, message: "Location was not available." }; } const url = new URL(COORDINATES);
  url.searchParams.set("x", String(input.longitude)); url.searchParams.set("y", String(input.latitude)); url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("vintage", "Current_Current"); url.searchParams.set("layers", "54"); url.searchParams.set("format", "json"); try { const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!response.ok) return { ok: false, message: "Location could not be matched. It was not saved." };
    const body = (await response.json()) as { result?: { geographies?: Record<string, Array<{ CD120?: string; STATE?: string }>> }; }; const layers = body.result?.geographies ?? {}; let district = "";
    let state = "";
    for (const [name, rows] of Object.entries(layers)) { if (!/congressional district/i.test(name) || !Array.isArray(rows)) continue; const row = rows[0]; if (row?.CD120 && /^\d{2}$/.test(row.CD120)) district = row.CD120;
      if (row?.STATE) state = row.STATE; } if (state && state !== "21") return { ok: false, message: "That location is outside Kentucky." };
    if (!district) return { ok: false, message: "Location could not be matched. It was not saved." }; return { ok: true, district };
  } catch { return { ok: false, message: "Location could not be matched. It was not saved." }; } }
