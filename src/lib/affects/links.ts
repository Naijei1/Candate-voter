import { loadGovernments, websiteHref, type LoadedState } from "../officials";
import type { AffectsPlace, Area, AreaKind } from "./types";

function directoryName(kind: AreaKind, censusName: string): string | null {
  if (kind === "county") {
    const parish = /^(.*) Parish$/i.exec(censusName);
    if (parish) return `PARISH OF ${parish[1]!.toUpperCase()}`;
    if (/ City and Borough$/i.test(censusName)) return null;
    const borough = /^(.*) Borough$/i.exec(censusName);
    if (borough) return `BOROUGH OF ${borough[1]!.toUpperCase()}`;
    const county = /^(.*) County$/i.exec(censusName);
    if (county) return `COUNTY OF ${county[1]!.toUpperCase()}`;
    return null;
  }
  if (kind === "city") return `CITY OF ${censusName.replace(/ city$/i, "").toUpperCase()}`;
  if (kind === "school") return censusName.toUpperCase().replace(/\bCOUNTY\b/g, "CO").replace(/\bSCHOOL DISTRICT\b/g, "SCH DIST");
  return null;
}

function countyKey(state: LoadedState, censusName: string): string | null {
  if (state.file.counties.includes(censusName)) return censusName;
  const hits = state.file.counties.filter((name) => name.toLowerCase() === censusName.toLowerCase());
  return hits.length === 1 ? hits[0]! : null;
}

function uniqueCountyHref(state: LoadedState, countyName: string | null): string | undefined {
  if (!countyName) return undefined;
  const index = state.file.counties.indexOf(countyName);
  if (index < 0) return undefined;
  const category = state.file.categories.indexOf("county");
  const hits = state.file.rows.filter((row) => row[1] === index && row[2] === category);
  if (hits.length !== 1) return undefined;
  const site = hits[0]?.[6];
  return site ? websiteHref(site, state.code) ?? undefined : undefined;
}

function matchHref(state: LoadedState, kind: AreaKind, area: Area, countyName: string | null): string | undefined {
  const want = directoryName(kind, area.name);
  if (want) {
    const category = kind === "county" ? "county" : kind === "city" ? "municipal" : "school";
    const catIndex = state.file.categories.indexOf(category as (typeof state.file.categories)[number]);
    const countyIndex = countyName ? state.file.counties.indexOf(countyName) : -1;
    const hits = state.file.rows.filter((row) => {
      if (row[0] !== want || row[2] !== catIndex) return false;
      if (kind !== "county" && countyIndex >= 0 && row[1] !== countyIndex) return false;
      return true;
    });
    if (hits.length > 1) return undefined;
    if (hits.length === 1) {
      const site = hits[0]?.[6];
      const href = site ? websiteHref(site, state.code) ?? undefined : undefined;
      if (href) return href;
    }
  } else if (kind !== "county") {
    return undefined;
  }
  if (kind !== "county") return undefined;
  return uniqueCountyHref(state, countyName ?? countyKey(state, area.name));
}

export async function linkAffectsPlace(place: AffectsPlace): Promise<AffectsPlace> {
  const pending = loadGovernments(place.state);
  if (!pending) return place;
  const loaded = await pending;
  const county = place.areas.county.length === 1 ? place.areas.county[0] : null;
  const countyRecord = county ? countyKey(loaded, county.name) : null;
  const areas = { ...place.areas };
  (["county", "city", "school"] as AreaKind[]).forEach((kind) => {
    if (areas[kind].length !== 1) return;
    const href = matchHref(loaded, kind, areas[kind][0]!, countyRecord);
    if (href) areas[kind] = [{ ...areas[kind][0]!, href }];
  });
  return { ...place, areas };
}
