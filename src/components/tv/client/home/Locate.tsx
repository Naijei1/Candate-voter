"use client";

import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { HOUSE_SEATS } from "@/lib/data/at-large";
import { stateName } from "@/lib/data/states";
import { districtFromPoint } from "@/lib/geo/address-district";
import { findRacesByZip } from "@/lib/lookup/find-races";
import { type ZipLookupPayload, normalizeZip, settleZipLookup, zipLookupErrorCopy } from "@/lib/lookup/zip-view";
import type { ZipRace } from "@/lib/tv/home";
import { Icon } from "../../Icon";

export type MatchRace = { raceId: string; title: string };
export type Match = { label: string; raceIds: string[] } | { label: string; outside: string; races: MatchRace[] };

function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${tail}`;
}

export function zipInputCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null;
  return normalizeZip(trimmed);
}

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
        <>
          {match.races.length ? (
            <ul className="match-l" role="list">
              {match.races.map((race) => (
                <li key={race.raceId}>
                  <Link href={`/races/${race.raceId}`}>
                    <b>{race.title}</b>
                    <span>Federal race records</span>
                    <Icon name="right" size="sm" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="match-n">
            <Link href={`/states/${match.outside.toLowerCase()}`}>{stateName(match.outside)} federal races and members of Congress</Link>
            <br />State and county ballots are coming next.
          </p>
        </>
      ) : (
        <>
          <ul className="match-l" role="list">
            {match.raceIds.map((raceId) => {
              const race = races[raceId];
              if (!race) return null;
              const shown = race.people.slice(0, 4);
              const extra = race.people.length - shown.length;
              return (
                <li key={raceId}>
                  <Link href={`/races/${raceId}`}>
                    <b>{race.title}</b>
                    <span>
                      {shown.map((person, index) => (
                        <Fragment key={`${person.name}-${index}`}>
                          {index > 0 ? " · " : ""}
                          {person.name} ({person.partyTag}){person.won ? <>{" "}<strong className="won-h">Won</strong></> : null}
                        </Fragment>
                      ))}
                      {extra > 0 ? ` and ${extra} more` : ""}
                    </span>
                    <Icon name="right" size="sm" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link className="btn ghost sm" href="/ballot">Kentucky ballot guide</Link>
        </>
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
        {busy ? "Checking location…" : "Use My Location"}
      </button>
      <div id="loc-note" className="loc-out" aria-live="polite">
        {note ? <p className="loc-note">{note}</p> : null}
        {match ? <MatchView match={match} races={races} onClear={() => setMatch(null)} /> : null}
      </div>
    </>
  );
}

export function zipMatch(payload: ZipLookupPayload, races: Record<string, ZipRace>): Match | null {
  const { zip, state, districts, senateRaceId } = payload;
  if (!state || !HOUSE_SEATS[state] || !districts.length) {
    return null;
  }
  const numbers = districts.map((row) => Number(row.district));
  const label =
    numbers.length > 1
      ? `ZIP ${zip} touches ${stateName(state)}’s Districts ${numbers.join(" and ")}. Your street address decides which one is yours.`
      : `ZIP ${zip} is in ${stateName(state)}’s ${numbers[0] === 0 ? "at-large" : ordinal(numbers[0])} Congressional District.`;
  if (state !== "KY") {
    const federal = (payload.races ?? []).map((race) => ({ raceId: race.raceId, title: race.title }));
    return { label, outside: state, races: federal };
  }
  return { label, raceIds: [senateRaceId, ...districts.map((row) => row.raceId)].filter((raceId): raceId is string => Boolean(raceId && races[raceId])) };
}

export function ZipFinder({ cycle, races, id = "zip" }: { cycle: number; races: Record<string, ZipRace>; id?: string }) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const flight = useRef(0);

  async function submit() {
    const zip = zipInputCode(value);
    setMatch(null);
    if (!zip) {
      setError("Enter a 5-digit ZIP code.");
      return;
    }
    if (zip === "00000") {
      setError("That ZIP did not match a district.");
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
    const found = zipMatch(result.payload, races);
    if (found) setMatch(found);
    else setError("That ZIP did not match a district in the 50 states.");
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
            flight.current += 1;
            setPending(false);
            setMatch(null);
            setValue(event.target.value.replace(/[^\d-]/g, "").slice(0, 10));
          }}
        />
        <button className="btn red sm" type="submit" disabled={pending}>
          {pending ? "Looking…" : "Find my races"}
        </button>
      </form>
      <div id={`${id}-out`} aria-live="polite">
        {error ? (
          <p className="loc-note">
            {error} <Link href="/states">Pick a state</Link>
          </p>
        ) : null}
        {match ? <MatchView match={match} races={races} onClear={() => setMatch(null)} /> : null}
      </div>
    </div>
  );
}
