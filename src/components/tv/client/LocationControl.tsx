"use client";
import { Button, Icon, Input, Select } from "@/components/ui";
import { connectedCopy, PLACE_COPY, type AskPlace } from "@/lib/askPlace";
import { isStateCode, stateOptions } from "@/lib/client";
import type { PlaceController } from "@/lib/usePlace";
import { useId, useState, type KeyboardEvent } from "react";

const STATES = stateOptions().filter(row => isStateCode(row.postal)).map(row => ({ value: row.postal, label: row.name }));

export function LocationIdle() {
  return (
    <div className="ask-place">
      <div className="ask-place-bar">
        <p className="ask-place-hint">{PLACE_COPY.idle}</p>
        <div className="ask-place-actions">
          <Button variant="secondary" size="sm" type="button" leadingIcon="pin">{PLACE_COPY.locate}</Button>
          <Button variant="ghost" size="sm" type="button">{PLACE_COPY.another}</Button>
        </div>
      </div>
    </div>
  );
}

function AreaForm({ place, id }: { place: PlaceController; id: string }) {
  const [zip, setZip] = useState("");
  const [state, setState] = useState("");
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.target instanceof HTMLSelectElement) return;
    event.preventDefault();
    place.close();
  };
  return (
    <form id={id} className="ask-place-form" aria-label={PLACE_COPY.another} onKeyDown={onKeyDown} onSubmit={event => { event.preventDefault(); void place.applyZip(zip); }}>
      <div className="ask-place-head">
        <p>{PLACE_COPY.fallback}</p>
        <Button variant="ghost" type="button" onClick={place.close}>{PLACE_COPY.close}</Button>
      </div>
      <div className="ask-place-fields">
        <Input ref={place.zipRef} label="ZIP code" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={zip} onChange={event => setZip(event.target.value.replace(/\D/g, "").slice(0, 5))} />
        <Button variant="secondary" type="submit" loading={place.pendingZip}>Find ZIP</Button>
        <Select label="State" placeholder="Pick a state" options={STATES} value={state} onChange={value => { setState(value); place.applyState(value); }} />
      </div>
    </form>
  );
}

export function LocationControl({ place }: { place: PlaceController }) {
  const formId = useId();
  const connected = place.place;
  const toggle = {
    ref: place.toggleRef,
    onClick: place.toggle,
    "aria-expanded": place.fallback,
    "aria-controls": place.fallback ? formId : undefined,
  };
  return (
    <div className="ask-place">
      <p className="sr" role="status">{place.status}</p>
      <div className="ask-place-bar">
        {connected ? (
          <>
            <p className="ask-place-status" tabIndex={-1} ref={place.statusRef}>
              <Icon name="pin" size="sm" /><span>{connectedCopy(connected, place.approximate)}</span>
            </p>
            <div className="ask-place-actions">
              <Button variant="ghost" size="sm" type="button" {...toggle}>{PLACE_COPY.change}</Button>
              <Button variant="ghost" size="sm" type="button" onClick={place.disconnect}>{PLACE_COPY.disconnect}</Button>
            </div>
          </>
        ) : (
          <>
            <p className="ask-place-hint">{PLACE_COPY.idle}</p>
            <div className="ask-place-actions">
              <Button variant="secondary" size="sm" type="button" ref={place.locateRef} loading={place.locating} aria-busy={place.locating || undefined} leadingIcon={place.locating ? undefined : "pin"} onClick={() => void place.locate()}>
                {place.locating ? PLACE_COPY.locating : PLACE_COPY.locate}
              </Button>
              <Button variant="ghost" size="sm" type="button" {...toggle}>{PLACE_COPY.another}</Button>
            </div>
          </>
        )}
      </div>
      {place.fallback ? <AreaForm place={place} id={formId} /> : null}
      {place.error ? <p className="err" role="alert">{place.error}</p> : null}
    </div>
  );
}

export function placePrompts(place: AskPlace | null, prompts: Record<string, string[]>, national: string[]): string[] {
  return place ? (prompts[place.state] ?? national) : national;
}
