"use client";
import { useState, useRef } from "react";
import type { ZipRace } from "./view";
import { HOUSE_SEATS, stateName, type ZipLookupPayload, normalizeZip, settleZipLookup, zipLookupErrorCopy } from "@/lib/model"; import { findRacesByZip } from "@/lib/actions";
export type MatchRace = { raceId: string; title: string; };
export type Match = { label: string; raceIds: string[]; } | { label: string; outside: string; races: MatchRace[]; };
function ordinal(n: number): string { const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"; return `${n}${tail}`; }
export function zipInputCode(value: string): string | null { const trimmed = value.trim(); if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null; return normalizeZip(trimmed); }
export function zipMatch(payload: ZipLookupPayload, races: Record<string, ZipRace>): Match | null {
  const { zip, state, districts, senateRaceId } = payload;
  if (!state || !HOUSE_SEATS[state] || !districts.length) { return null; } const numbers = districts.map((row) => Number(row.district));
  const label = numbers.length > 1 ? `ZIP ${zip} touches ${stateName(state)}’s Districts ${numbers.join(" and ")}. Your street address decides which one is yours.` : `ZIP ${zip} is in ${stateName(state)}’s ${numbers[0] === 0 ? "at-large" : ordinal(numbers[0])} Congressional District.`;
  if (state !== "KY") { const federal = (payload.races ?? []).map((race) => ({ raceId: race.raceId, title: race.title })); return { label, outside: state, races: federal }; }
  return { label, raceIds: [senateRaceId, ...districts.map((row) => row.raceId)].filter((raceId): raceId is string => Boolean(raceId && races[raceId])) };
}
export function useZip(cycle: number, races: Record<string, ZipRace>) {
  const [value, setValue] = useState(""); const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null); const [match, setMatch] = useState<Match | null>(null); const flight = useRef(0); const inputRef = useRef<HTMLInputElement>(null); async function submit() {
    const zip = zipInputCode(value); setMatch(null); if (!zip) { setError("Enter a 5-digit ZIP code."); return; } if (zip === "00000") { setError("That ZIP did not match a district."); return; }
    const ticket = ++flight.current; setPending(true); setError(null);
    const result = await settleZipLookup(findRacesByZip(zip, cycle).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null }))); if (ticket !== flight.current) return; setPending(false);
    if (!result.ok) { setError(zipLookupErrorCopy(result)); return; } const found = zipMatch(result.payload, races); if (found) {
      setMatch(found);
      window.dispatchEvent(new CustomEvent("vote:zip", { detail: result.payload }));
    } else setError("That ZIP did not match a district in the 50 states.");
  }
  return { value, setValue, match, setMatch, pending, setPending, error, setError, flight, inputRef, submit };
}
