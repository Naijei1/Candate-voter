"use client";
import { Button, Icon, Input } from "@/components/ui";
import { StatePickerMap, type ShapeMap } from "@/components/tv/client/StatePickerMap";
import { connectedCopy, PLACE_COPY, type AskPlace } from "@/lib/askPlace";
import type { PlaceController } from "@/lib/usePlace";
import { useId, useState, type KeyboardEvent } from "react";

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

function AreaForm({ place, id, map, selected }: { place: PlaceController; id: string; map: ShapeMap; selected: string | null }) {
  const [zip, setZip] = useState("");
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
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
      </div>
      <StatePickerMap mode="select" id="state-pick-ask" label="Choose a state" map={map} compact selected={selected} action="set your area"
        onSelect={code => { if (code) place.applyState(code); else place.disconnect(); }} />
    </form>
  );
}

export function LocationControl({ place, map, selected }: { place: PlaceController; map: ShapeMap; selected?: string | null }) {
  const formId = useId();
  const connected = place.place;
  const picked = selected === undefined ? place.place?.state ?? null : selected;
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
      {place.fallback ? <AreaForm place={place} id={formId} map={map} selected={picked} /> : null}
      {place.error ? <p className="err" role="alert">{place.error}</p> : null}
    </div>
  );
}

export function placePrompts(place: AskPlace | null, prompts: Record<string, string[]>, national: string[]): string[] {
  return place ? (prompts[place.state] ?? national) : national;
}
