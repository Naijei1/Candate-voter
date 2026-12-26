"use client";
import { Button, Icon } from "@/components/ui";
import { connectedCopy, placeLabel, PLACE_COPY, urlAreaCopy, type AskPlace } from "@/lib/askPlace";
import { stateName, type StateCode } from "@/lib/client";
import type { PlaceController } from "@/lib/usePlace";

export function LocationIdle() {
  return (
    <div className="ask-place">
      <div className="ask-place-bar">
        <Button variant="ghost" size="sm" type="button" leadingIcon="pin">{PLACE_COPY.locate}</Button>
      </div>
    </div>
  );
}

function LocateButton({ place, retry }: { place: PlaceController; retry: boolean }) {
  return (
    <Button variant="ghost" size="sm" type="button" ref={place.locateRef} loading={place.locating} aria-busy={place.locating || undefined} aria-label={retry ? PLACE_COPY.retryLabel : undefined} leadingIcon={place.locating || retry ? undefined : "pin"} onClick={() => void place.locate()}>
      {place.locating ? PLACE_COPY.locating : retry ? PLACE_COPY.retry : PLACE_COPY.locate}
    </Button>
  );
}

export function LocationControl({ place, urlState = null }: { place: PlaceController; urlState?: StateCode | null }) {
  const spoken = urlState ? urlAreaCopy(urlState) : place.place ? connectedCopy(place.place, place.approximate) : null;
  const label = urlState ? stateName(urlState) : place.place ? placeLabel(place.place, place.approximate) : null;
  const failed = Boolean(place.error) && !spoken && !place.locating;
  return (
    <div className="ask-place">
      <p className="sr" role="status">{urlState ? "" : place.status}</p>
      {spoken ? (
        <div className="ask-place-bar">
          <p className="ask-place-status" tabIndex={-1} ref={place.statusRef}>
            <Icon name="pin" size="sm" /><span className="sr">{spoken}</span><span aria-hidden="true">{label}</span>
          </p>
          <Button variant="ghost" size="sm" type="button" aria-label={PLACE_COPY.clear} onClick={place.disconnect}><Icon name="close" size="sm" /></Button>
        </div>
      ) : (
        <div className="ask-place-bar">
          {failed ? <p className="ask-place-note" aria-hidden="true">{place.error}</p> : null}
          <LocateButton place={place} retry={failed} />
        </div>
      )}
    </div>
  );
}

export function placePrompts(place: AskPlace | null, prompts: Record<string, string[]>, national: string[]): string[] {
  return place ? (prompts[place.state] ?? national) : national;
}
