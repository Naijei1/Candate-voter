"use client";
import { Button, Input, TextLink } from "@/components/ui";
import { ExtLink } from "@/components/tv/ExtLink";
import { stateName } from "@/lib/client";
import { AREA_KINDS, AREA_LABELS, type AffectsPlace, type AreaKind, type PlaceResult } from "@/lib/affects/types";

function areaText(kind: AreaKind, place: AffectsPlace): string {
  if (place.missing.includes(kind)) return "Could not confirm";
  const rows = place.areas[kind];
  if (rows.length === 0) return place.precision === "address" && kind === "city" ? "Outside city limits" : "None found for this ZIP";
  const names = rows.map((row) => row.name).join(", ");
  return rows.length > 1 && place.precision === "zip" ? `Possible: ${names}` : names;
}

export function locationMessage(result: PlaceResult | null, pending: boolean): string {
  if (pending) return "Looking…";
  if (!result) return "";
  if (!result.ok) {
    if (result.reason === "invalid") return "Enter a 5-digit ZIP code.";
    if (result.reason === "not-found") return "Census has no map area for that ZIP. Some ZIPs serve only PO boxes. Try the ZIP where you live.";
    return "The Census lookup is not responding. Try again in a few minutes.";
  }
  const outside = result.place.state !== "KY" ? ` Federal laws below apply in ${stateName(result.place.state)}. We do not have House votes for ${stateName(result.place.state)} here.` : "";
  if (result.note === "address-not-found") return `We could not match that address. These results use your ZIP only.${outside}`;
  if (result.note === "address-ambiguous") return `That address matched more than one place. Add a direction or street type, such as N or Ave.${outside}`;
  if (result.note === "address-unavailable") return `The address lookup is not responding. These results use your ZIP only.${outside}`;
  if (result.place.state !== "KY") return `Federal laws below apply in ${stateName(result.place.state)}. We do not have House votes for ${stateName(result.place.state)} here.`;
  if (result.place.precision === "address") {
    if (result.place.missing.length) return "Some areas could not be confirmed from that address.";
    return "Confirmed by street address.";
  }
  const multi = AREA_KINDS.some((kind) => result.place.areas[kind].length > 1);
  if (multi) return `ZIP ${result.place.zip} touches more than one district. Add your street address to confirm yours.`;
  return `Results for ZIP ${result.place.zip}.`;
}

export function keptLookupMessage(result: PlaceResult, zip: string): string {
  return `${locationMessage(result, false)} The results shown below are still for ZIP ${zip}.`;
}

export function LocationForm({
  zip,
  street,
  pending,
  result,
  keptError,
  onZip,
  onStreet,
  onSubmit,
}: {
  zip: string;
  street: string;
  pending: boolean;
  result: PlaceResult | null;
  keptError?: string | null;
  onZip: (value: string) => void;
  onStreet: (value: string) => void;
  onSubmit: () => void;
}) {
  const place = result?.ok ? result.place : null;
  const message = keptError || locationMessage(result, pending);
  return (
    <section className="frame aff-form">
      <div className="frame-b grid gap-4">
        <h1>What affects you</h1>
        <p>See government actions that could affect your household, in plain words.</p>
        <form
          className="aff-fields aff-location"
          onSubmit={(event) => {
            event.preventDefault();
            if (!pending) onSubmit();
          }}
        >
          <Input label="ZIP code" id="aff-zip" name="zip" value={zip} inputMode="numeric" autoComplete="postal-code" maxLength={10} placeholder="5-digit ZIP code" onChange={(event) => onZip(event.target.value.replace(/[^\d-]/g, "").slice(0, 10))} />
          <Input label="Street address (optional)" id="aff-street" name="street" value={street} autoComplete="street-address" maxLength={120} placeholder="Street number and name" hint="Confirms your exact districts." onChange={(event) => onStreet(event.target.value.slice(0, 120))} />
          <Button variant="primary" type="submit" loading={pending}>
            {pending ? "Looking…" : "Show my results"}
          </Button>
        </form>
        {message && !pending ? <p aria-live="polite">{message}</p> : pending ? <p className="sr" aria-live="polite">{locationMessage(result, pending)}</p> : null}
      </div>
      {place ? (
        <div className="cells aff-areas">
          {AREA_KINDS.map((kind) => (
            <div key={kind}>
              <p className="muted">{AREA_LABELS[kind]}</p>
              <p>
                {place.areas[kind].length === 1 && place.areas[kind][0]?.href ? <ExtLink href={place.areas[kind][0]!.href!}>{areaText(kind, place)}</ExtLink> : areaText(kind, place)}
              </p>
            </div>
          ))}
        </div>
      ) : null}
      {place ? (
        <p className="frame-b">
          <TextLink href={place.state === "KY" ? "/ballot" : `/states/${place.state.toLowerCase()}`}>{place.state === "KY" ? "See who is on your ballot" : `See who filed in ${stateName(place.state)}`}</TextLink>
        </p>
      ) : null}
      <p className="frame-f">Your ZIP code and any street address go through our server to the U.S. Census Bureau to match your districts. We do not save your street address. Our server may temporarily keep a ZIP code and its matched areas in memory to speed up lookups, without linking them to you. Your browser saves your ZIP, matched areas, and optional household details for 90 days after your last change. Household details are never sent to us.</p>
    </section>
  );
}
