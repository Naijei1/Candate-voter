import { TextLink } from "@/components/ui";
import { ExtLink } from "@/components/tv/ExtLink";
import { countySlug, stateName } from "@/lib/client";
import type { AffectsPlace, Level } from "@/lib/affects/types";

function bodies(place: AffectsPlace | null) {
  if (!place) return [];
  return (["county", "city", "school"] as const).flatMap((kind) => (place.areas[kind].length === 1 ? place.areas[kind] : []));
}

export function Coverage({ place, level }: { place: AffectsPlace | null; level: "all" | Level }) {
  const kentucky = place?.state === "KY";
  const confirmed = bodies(place);
  const linked = confirmed.filter((area) => area.href);
  const county = place?.areas.county.length === 1 ? place.areas.county[0] : null;
  const countyName = county?.name.replace(/ County$/i, "") ?? "";
  const showLocal = level === "all" || level === "local";
  const showState = level === "all" || level === "state";
  const showFederal = level === "all" || level === "federal";
  return (
    <>
      {showLocal ? (
        <article className="frame">
          <div className="frame-b grid gap-3">
            <h3>Local decisions</h3>
            <p>We do not have ordinances, resolutions, budgets or school board decisions yet.{linked.length ? " These official sites are where to look for them." : ""}</p>
            {!place ? (
              <p>Add your ZIP code to see official links for your area.</p>
            ) : (
              <>
                {confirmed.length ? (
                  <ul className="grid gap-2">
                    {confirmed.map((area) => (
                      <li key={area.id}>
                        {area.href ? <ExtLink href={area.href}>{area.name}</ExtLink> : area.name}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {linked.length === 0 ? <p>We could not confirm an official local link for this area.</p> : null}
              </>
            )}
            {countyName && kentucky ? <TextLink href={`/local/${countySlug(countyName)}`}>All local offices in {countyName} County</TextLink> : null}
          </div>
        </article>
      ) : null}
      {showState ? (
        <article className="frame">
          <div className="frame-b grid gap-3">
            <h3>State decisions</h3>
            {!place ? (
              <p>Add your ZIP code to see state records for your area.</p>
            ) : kentucky ? (
              <>
                <p>We do not have Kentucky bills, laws or regulations yet. The General Assembly publishes its records on its own site.</p>
                <ExtLink href="https://legislature.ky.gov">Kentucky General Assembly</ExtLink>
              </>
            ) : (
              <>
                <p>We do not have {stateName(place.state)} bills, laws or regulations yet.</p>
                <TextLink href={`/states/${place.state.toLowerCase()}#local`}>{stateName(place.state)} records</TextLink>
              </>
            )}
          </div>
        </article>
      ) : null}
      {showFederal ? (
        <article className="frame">
          <div className="frame-b grid gap-3">
            <h3>Other federal actions</h3>
            <p>We do not have pending bills, executive orders or agency rules yet.</p>
            <p className="flex flex-wrap gap-3">
              <ExtLink href="https://www.congress.gov">Congress.gov</ExtLink>
              <ExtLink href="https://www.federalregister.gov">FederalRegister.gov</ExtLink>
            </p>
          </div>
        </article>
      ) : null}
      <details className="disc">
        <summary>What the stages mean</summary>
        <dl className="facts">
          <div>
            <dt>Proposed</dt>
            <dd>A bill or rule has been introduced. None of the current records are at this stage.</dd>
          </div>
          <div>
            <dt>Under review</dt>
            <dd>A committee or agency is still reviewing it. None of the current records are at this stage.</dd>
          </div>
          <div>
            <dt>Passed</dt>
            <dd>Congress passed it and it was signed into law. We keep this label unless the law text gives an effective date.</dd>
          </div>
          <div>
            <dt>In effect</dt>
            <dd>The law text gives an effective date that has already arrived.</dd>
          </div>
        </dl>
      </details>
    </>
  );
}
