"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { stateName } from "@/lib/data/states";
import { districtFromPoint } from "@/lib/geo/address-district";
import { findRacesByZip } from "@/lib/lookup/find-races";
import { normalizeZip, settleZipLookup, zipLookupErrorCopy } from "@/lib/lookup/zip-view";
import type { ZipRace } from "@/lib/tv/home";
import { Icon } from "../../Icon";

export type Match = { label: string; raceIds: string[] } | { label: string; outside: string };

function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${tail}`;
}

/** The races a match points to, each with its candidates in one line. */
export function MatchView({ match, races, onClear }: { match: Match; races: Record<string, ZipRace>; onClear?: () => void }) {
  return (
    <div className="match" role="status">
      <p className="match-h">
        <Icon name="pin" size="sm" />
        <b>{match.label}</b>
        {onClear ? (
          <button className="linkbtn" type="button" onClick={onClear}>
            Clear
          </button>
        ) : null}
      </p>
      {"outside" in match ? (
        <p className="match-n">
          {match.outside} THE VOTE covers Kentucky right now. <Link href="/states">See every state</Link>
        </p>
      ) : (
        <ul className="match-l" role="list">
          {match.raceIds.map((raceId) => {
            const race = races[raceId];
            if (!race) return null;
            return (
              <li key={raceId}>
                <Link href={`/races/${raceId}`}>
                  <b>{race.title}</b>
                  <span>
                    {race.people
                      .slice(0, 4)
                      .map((person) => `${person.name} (${person.partyTag})${person.won ? ", won" : ""}`)
                      .join(" · ")}
                    {race.people.length > 4 ? ` and ${race.people.length - 4} more` : ""}
                  </span>
                  <Icon name="right" size="sm" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function districtMatch(code: string, cycle: number, state: string, races: Record<string, ZipRace>): Match {
  const number = Number(code);
  const house = `${cycle}-house-${state}-${code.padStart(2, "0")}`;
  const senate = `${cycle}-senate-${state}`;
  return {
    label: `You are in ${stateName(state)}’s ${number === 0 ? "at-large" : ordinal(number)} Congressional District.`,
    raceIds: [senate, house].filter((id) => races[id]),
  };
}

/** Use My Location: the browser asks first, the point goes to the Census geocoder, and nothing is saved. */
export function LocateButton({ cycle, state, races, className = "btn red" }: { cycle: number; state: string; races: Record<string, ZipRace>; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);

  function locate() {
    setNote(null);
    setMatch(null);
    if (!("geolocation" in navigator)) {
      setNote("Your browser does not share location. Enter a ZIP code or pick your county.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const found = await districtFromPoint({ latitude: position.coords.latitude, longitude: position.coords.longitude }).catch(() => null);
        setBusy(false);
        if (!found || !found.ok) {
          setNote(found ? found.message : "Location could not be matched. It was not saved.");
          return;
        }
        setMatch(districtMatch(found.district, cycle, state, races));
      },
      () => {
        setBusy(false);
        setNote("Location is off or was not shared. Enter a ZIP code or pick your county.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
    );
  }

  return (
    <>
      <button className={className} type="button" onClick={locate} disabled={busy} aria-describedby="loc-note">
        <Icon name="pin" size="sm" />
        {busy ? "Finding you…" : "Use My Location"}
      </button>
      <div id="loc-note" className="loc-out" aria-live="polite">
        {note ? <p className="loc-note">{note}</p> : null}
        {match ? <MatchView match={match} races={races} onClear={() => setMatch(null)} /> : null}
      </div>
    </>
  );
}

/** ZIP code to races, through the THE VOTE lookup API. A ZIP on a district line lists every district it touches. */
export function ZipFinder({ cycle, races, id = "zip" }: { cycle: number; races: Record<string, ZipRace>; id?: string }) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const flight = useRef(0);

  async function submit() {
    const zip = normalizeZip(value);
    setMatch(null);
    if (!zip) {
      setError("Enter a 5-digit ZIP code.");
      return;
    }
    const ticket = ++flight.current;
    setPending(true);
    setError(null);
    const result = await settleZipLookup(findRacesByZip(zip, cycle).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null })));
    if (ticket !== flight.current) return;
    setPending(false);
    if (!result.ok) {
      setError(zipLookupErrorCopy(result));
      return;
    }
    const { state, districts, senateRaceId } = result.payload;
    if (!state) {
      setError("That ZIP did not match a state.");
      return;
    }
    if (!races[senateRaceId ?? ""] && !districts.some((row) => races[row.raceId])) {
      setMatch({ label: `ZIP ${zip} is in ${stateName(state)}.`, outside: "" });
      return;
    }
    const numbers = districts.map((row) => Number(row.district));
    const label =
      numbers.length > 1
        ? `ZIP ${zip} touches ${stateName(state)}’s Districts ${numbers.join(" and ")}. Your street address decides which one is yours.`
        : `ZIP ${zip} is in ${stateName(state)}’s ${numbers[0] === 0 ? "at-large" : ordinal(numbers[0])} Congressional District.`;
    setMatch({ label, raceIds: [senateRaceId, ...districts.map((row) => row.raceId)].filter((raceId): raceId is string => Boolean(raceId && races[raceId])) });
  }

  return (
    <div className="zipf">
      <form
        className="zipf-f"
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending) void submit();
        }}
      >
        <Icon name="pin" size="sm" />
        <label className="sr" htmlFor={`${id}-in`}>
          ZIP code
        </label>
        <input
          id={`${id}-in`}
          name="zip"
          value={value}
          inputMode="numeric"
          autoComplete="postal-code"
          enterKeyHint="go"
          maxLength={10}
          placeholder="ZIP code, e.g. 42025"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-out`}
          onChange={(event) => {
            setError(null);
            setValue(event.target.value.replace(/[^\d-]/g, "").slice(0, 10));
          }}
        />
        <button className="btn red sm" type="submit" disabled={pending}>
          {pending ? "Looking…" : "Find My Races"}
        </button>
      </form>
      <div id={`${id}-out`} aria-live="polite">
        {error ? (
          <p className="loc-note">
            {error} <Link href="/ballot">Pick your county instead</Link>
          </p>
        ) : null}
        {match ? <MatchView match={match} races={races} onClear={() => setMatch(null)} /> : null}
      </div>
    </div>
  );
}
