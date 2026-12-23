"use client";
import { Button, Input, Select } from "@/components/ui";
import { connectedCopy, PLACE_COPY, type AskPlace } from "@/lib/askPlace";
import { isStateCode, stateOptions } from "@/lib/client";
import type { PlaceController } from "@/lib/usePlace";
import { useEffect, useState } from "react";

const STATES = stateOptions().filter(row => isStateCode(row.postal)).map(row => ({ value: row.postal, label: row.name }));

export function LocationIdle() {
  return (
    <div className="ask-place">
      <div className="ask-place-row">
        <Button variant="primary" type="button">{PLACE_COPY.locate}</Button>
        <Button variant="ghost" type="button">{PLACE_COPY.another}</Button>
      </div>
    </div>
  );
}

export function LocationControl({ place }: { place: PlaceController }) {
  const [zip, setZip] = useState("");
  const [state, setState] = useState("");
  const connected = place.place;
  useEffect(() => {
    if (place.fallback) return;
    setZip("");
    setState("");
  }, [place.fallback, place.place]);
  return (
    <div className="ask-place">
      <p className="sr" role="status">{place.status}</p>
      {place.error ? <p className="err" role="alert">{place.error}</p> : null}
      {connected ? (
        <div className="ask-place-pill">
          <p className="ask-place-status" tabIndex={-1} ref={place.statusRef}>{connectedCopy(connected, place.approximate)}</p>
          <div className="ask-place-row">
            <Button variant="secondary" type="button" onClick={place.change}>{PLACE_COPY.change}</Button>
            <Button variant="ghost" type="button" onClick={place.disconnect}>{PLACE_COPY.disconnect}</Button>
          </div>
        </div>
      ) : (
        <div className="ask-place-row">
          <Button variant="primary" type="button" ref={place.locateRef} loading={place.locating} aria-busy={place.locating || undefined} onClick={() => void place.locate()}>
            {place.locating ? PLACE_COPY.locating : PLACE_COPY.locate}
          </Button>
          <Button variant="ghost" type="button" onClick={place.change}>{PLACE_COPY.another}</Button>
        </div>
      )}
      {place.fallback ? (
        <form className="ask-place-fallback" onSubmit={event => { event.preventDefault(); void place.applyZip(zip); }}>
          <p className="muted">{PLACE_COPY.fallback}</p>
          <div className="ask-place-fields">
            <Input ref={place.zipRef} label="ZIP code" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={zip} onChange={event => setZip(event.target.value.replace(/\D/g, "").slice(0, 5))} />
            <Button variant="secondary" type="submit" loading={place.pendingZip}>Find ZIP</Button>
            <Select label="State" placeholder="Pick a state" options={STATES} value={state} onChange={value => { setState(value); place.applyState(value); }} />
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function placePrompts(place: AskPlace | null, prompts: Record<string, string[]>, national: string[]): string[] {
  return place ? (prompts[place.state] ?? national) : national;
}
