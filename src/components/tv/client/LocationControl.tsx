"use client";
import { Button, Icon } from "@/components/ui";
import { connectedCopy, PLACE_COPY, urlAreaCopy, type AskPlace } from "@/lib/askPlace";
import type { StateCode } from "@/lib/client";
import type { PlaceController } from "@/lib/usePlace";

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

export function LocationControl({ place, urlState = null }: { place: PlaceController; urlState?: StateCode | null }) {
  const area = urlState ? urlAreaCopy(urlState) : place.place ? connectedCopy(place.place, place.approximate) : null;
  const failed = Boolean(place.error) && !area && !place.locating;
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
      ) : failed ? (
        <div className="ask-place-bar">
          <p className="ask-place-note" aria-hidden="true">{place.error}</p>
          <div className="ask-place-actions">
            <LocateButton place={place} label={PLACE_COPY.retry} />
          </div>
        </div>
      ) : (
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
