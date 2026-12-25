"use client";
import { Button, Icon, Input } from "@/components/ui";
import { connectedCopy, PLACE_COPY, urlAreaCopy, type AskPlace } from "@/lib/askPlace";
import type { StateCode } from "@/lib/client";
import type { PlaceController } from "@/lib/usePlace";
import { useId, useState, type KeyboardEvent } from "react";

export function LocationIdle() {
  return (
    <div className="ask-place">
      <div className="ask-place-bar">
        <p className="ask-place-hint">{PLACE_COPY.idle}</p>
        <div className="ask-place-actions">
          <Button variant="secondary" size="sm" type="button" leadingIcon="pin">{PLACE_COPY.locate}</Button>
        </div>
      </div>
    </div>
  );
}

function LocateButton({ place, label }: { place: PlaceController; label: string }) {
  return (
    <Button variant="secondary" size="sm" type="button" ref={place.locateRef} loading={place.locating} aria-busy={place.locating || undefined} leadingIcon={place.locating ? undefined : "pin"} onClick={() => void place.locate()}>
      {place.locating ? PLACE_COPY.locating : label}
    </Button>
  );
}

function ZipFallback({ place }: { place: PlaceController }) {
  const [zip, setZip] = useState("");
  const errorId = useId();
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    place.close();
  };
  return (
    <form className="ask-place-form" aria-label={PLACE_COPY.fallback} onKeyDown={onKeyDown} onSubmit={event => { event.preventDefault(); void place.applyZip(zip); }}>
      <div className="ask-place-head">
        {place.error
          ? <p key="error" id={errorId} className="err" role="alert">{place.error}</p>
          : <p key="hint">{PLACE_COPY.fallback}</p>}
        <Button variant="ghost" type="button" onClick={place.close}>{PLACE_COPY.close}</Button>
      </div>
      <div className="ask-place-fields">
        <Input ref={place.zipRef} label="ZIP code" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={zip} aria-describedby={place.error ? errorId : undefined} onChange={event => setZip(event.target.value.replace(/\D/g, "").slice(0, 5))} />
        <Button variant="secondary" type="submit" loading={place.pendingZip}>Find ZIP</Button>
      </div>
      <div className="ask-place-actions">
        <LocateButton place={place} label={PLACE_COPY.retry} />
      </div>
    </form>
  );
}

export function LocationControl({ place, urlState = null }: { place: PlaceController; urlState?: StateCode | null }) {
  const area = urlState ? urlAreaCopy(urlState) : place.place ? connectedCopy(place.place, place.approximate) : null;
  return (
    <div className="ask-place">
      <p className="sr" role="status">{urlState ? "" : place.status}</p>
      {area ? (
        <div className="ask-place-bar">
          <p className="ask-place-status" tabIndex={-1} ref={place.statusRef}>
            <Icon name="pin" size="sm" /><span>{area}</span>
          </p>
          <div className="ask-place-actions">
            <Button variant="ghost" size="sm" type="button" onClick={place.disconnect}>{PLACE_COPY.disconnect}</Button>
          </div>
        </div>
      ) : place.fallback ? <ZipFallback place={place} /> : (
        <div className="ask-place-bar">
          <p className="ask-place-hint">{PLACE_COPY.idle}</p>
          <div className="ask-place-actions">
            <LocateButton place={place} label={PLACE_COPY.locate} />
          </div>
        </div>
      )}
    </div>
  );
}

export function placePrompts(place: AskPlace | null, prompts: Record<string, string[]>, national: string[]): string[] {
  return place ? (prompts[place.state] ?? national) : national;
}
