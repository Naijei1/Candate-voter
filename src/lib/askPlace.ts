import { houseDistrictCodes, isStateCode, normalizeZip, stateMentionedIn, stateName, visitorQuestion, type StateCode } from "./client";

export type AskPlace = { state: StateCode; district: string | null; zip?: string; approximate?: boolean };
export type PlaceFocus = "status" | "locate";
export type FocusNode = { focus: () => void };
export type PlaceLookup =
  | { ok: true; state: StateCode; district: string | null }
  | { ok: false; reason: "outside" | "unavailable" };
export type LocateFail = "denied" | "timeout" | "unsupported" | "outside" | "unavailable";

export const ASK_PLACE_KEY = "tv-ask-place";
export const ACCURACY_LIMIT_M = 5000;
export const LOCATE_OPTIONS: PositionOptions = { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 };

export const PLACE_COPY = {
  locate: "Use my location",
  locating: "Finding your district…",
  idle: "Set your area for local answers",
  retry: "Try my location again",
  disconnect: "Disconnect",
  denied: "Location is off for this site. Include your ZIP in your question instead.",
  timeout: "Finding your location took too long. Try again or include your ZIP in your question.",
  unsupported: "This browser can't share your location. Include your ZIP in your question instead.",
  outside: "That location is outside the 50 states we cover. Include a ZIP in your question instead.",
  unavailable: "We couldn't match your location. Try again or include your ZIP in your question.",
} as const;

export function roundCoord(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function roundedPoint(latitude: number, longitude: number): { latitude: number; longitude: number } {
  return { latitude: roundCoord(latitude), longitude: roundCoord(longitude) };
}

export function failCopy(reason: LocateFail): string {
  return PLACE_COPY[reason];
}

export function geoFail(code: number | undefined): LocateFail {
  if (code === 1) return "denied";
  if (code === 3) return "timeout";
  return "unavailable";
}

export function canShareLocation(nav: { geolocation?: unknown } | undefined, secure: boolean): boolean {
  return Boolean(nav?.geolocation) && secure;
}

export function districtLabel(state: string, district: string | null): string {
  if (!district) return "";
  if (district === "00" && houseDistrictCodes(state).length === 1) return "at-large";
  return `District ${Number(district)}`;
}

export function connectedCopy(place: AskPlace, approximate = false): string {
  const name = stateName(place.state);
  if (approximate || place.approximate) return `${name} (approximate)`;
  const district = districtLabel(place.state, place.district);
  return district ? `Location connected: ${name}, ${district}` : `Location connected: ${name}`;
}

export function urlAreaCopy(state: StateCode): string {
  return `Showing ${stateName(state)}`;
}

export function applyPlaceFocus(target: PlaceFocus | null, nodes: Partial<Record<PlaceFocus, FocusNode | null>>): PlaceFocus | null {
  if (!target) return null;
  const node = nodes[target];
  if (!node) return target;
  node.focus();
  return null;
}

export function parseAskPlace(value: unknown): AskPlace | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as { state?: unknown; district?: unknown; zip?: unknown; approximate?: unknown };
  if (typeof row.state !== "string" || !isStateCode(row.state)) return null;
  const district = row.district == null || row.district === "" ? null : typeof row.district === "string" ? row.district : null;
  if (district && !houseDistrictCodes(row.state).includes(district)) return null;
  const zip = typeof row.zip === "string" ? normalizeZip(row.zip) ?? undefined : undefined;
  const approximate = row.approximate === true;
  return { state: row.state, district, ...(zip ? { zip } : {}), ...(approximate ? { approximate: true } : {}) };
}

export function readAskPlace(storage: Pick<Storage, "getItem"> | null | undefined = typeof sessionStorage === "undefined" ? null : sessionStorage): AskPlace | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ASK_PLACE_KEY);
    return raw ? parseAskPlace(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeAskPlace(place: AskPlace | null, storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined = typeof sessionStorage === "undefined" ? null : sessionStorage): void {
  if (!storage) return;
  try {
    if (!place) storage.removeItem(ASK_PLACE_KEY);
    else storage.setItem(ASK_PLACE_KEY, JSON.stringify({ state: place.state, district: place.district, ...(place.zip ? { zip: place.zip } : {}), ...(place.approximate ? { approximate: true } : {}) }));
  } catch {}
}

export function applyAccuracy(place: AskPlace, accuracy: number | undefined): { place: AskPlace; approximate: boolean } {
  if (accuracy != null && Number.isFinite(accuracy) && accuracy > ACCURACY_LIMIT_M) return { place: { state: place.state, district: null, approximate: true }, approximate: true };
  return { place: { state: place.state, district: place.district }, approximate: false };
}

export function placeFromZip(zip: string, payload: { state: string | null; districts: Array<{ district: string }> }): AskPlace | null {
  const code = normalizeZip(zip);
  if (!code || !payload.state || !isStateCode(payload.state) || !payload.districts.length) return null;
  if (payload.districts.length > 1) return { state: payload.state, district: null, zip: code };
  const raw = String(payload.districts[0]?.district ?? "").trim();
  const district = /^\d{1,2}$/.test(raw) ? raw.padStart(2, "0") : "";
  if (!houseDistrictCodes(payload.state).includes(district)) return null;
  return { state: payload.state, district, zip: code };
}

export function placeFromState(state: string): AskPlace | null {
  return isStateCode(state) ? { state, district: null } : null;
}

export function placeFromChat(message: string, context: { state?: string; district?: string; zip?: string } | null | undefined): AskPlace | null {
  const zip = context?.zip ? normalizeZip(context.zip) : null;
  if (!zip || !context?.state || !isStateCode(context.state)) return null;
  const question = visitorQuestion(message);
  const named = question.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  if (named !== zip) return null;
  if (stateMentionedIn(question) || districtMentionedIn(question, context.state)) return null;
  return parseAskPlace({ state: context.state, district: context.district ?? null, zip });
}

export function districtMentionedIn(message: string, state?: string | null): string | null {
  const question = message.trim();
  const number = question.match(/(?<!school\s)\bdistrict\s*#?(\d{1,2})\b/i)?.[1]
    ?? question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1]
    ?? (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`, "i"))?.[1] : undefined);
  if (!number) return null;
  const code = number.padStart(2, "0");
  if (state && isStateCode(state) && !houseDistrictCodes(state).includes(code)) return null;
  return code;
}

export function chatPlaceContext(input: {
  message: string;
  saved?: AskPlace | null;
  pageState?: string;
  mentioned: (text: string) => string | null;
  zipIn: (text: string) => string | undefined;
}): { state?: string; district?: string; zip?: string } {
  const namedZip = input.zipIn(input.message);
  if (namedZip) return { zip: namedZip };
  const namedState = input.mentioned(input.message);
  const namedDistrict = districtMentionedIn(input.message, namedState && isStateCode(namedState) ? namedState : input.pageState ?? input.saved?.state);
  if (namedState && isStateCode(namedState)) {
    const district = namedDistrict ?? (input.saved?.district && namedState === input.saved.state ? input.saved.district : undefined);
    return { state: namedState, ...(district ? { district } : {}) };
  }
  if (namedDistrict) {
    const state = input.pageState && isStateCode(input.pageState) ? input.pageState : input.saved?.state;
    if (state && houseDistrictCodes(state).includes(namedDistrict)) return { state, district: namedDistrict };
  }
  if (input.pageState && isStateCode(input.pageState)) return { state: input.pageState };
  if (input.saved?.zip) return { state: input.saved.state, zip: input.saved.zip };
  if (input.saved) return { state: input.saved.state, ...(input.saved.district ? { district: input.saved.district } : {}) };
  return {};
}

export function requestHasCoords(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const text = JSON.stringify(body);
  return /latitude|longitude/i.test(text);
}

type GeoError = { code?: number };
type GeoLike = {
  getCurrentPosition: (success: (position: { coords: { latitude: number; longitude: number; accuracy?: number } }) => void, error: (error: GeoError) => void, options?: PositionOptions) => void;
};

export async function readBrowserPoint(geo: GeoLike): Promise<{ latitude: number; longitude: number; accuracy?: number }> {
  return new Promise((resolve, reject) => {
    geo.getCurrentPosition(
      position => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy }),
      error => reject(error),
      LOCATE_OPTIONS,
    );
  });
}

export async function locatePlace(input: {
  ticket: number;
  current: () => number;
  geo: GeoLike;
  lookup: (point: { latitude: number; longitude: number }) => Promise<PlaceLookup>;
}): Promise<{ ok: true; place: AskPlace; approximate: boolean } | { ok: false; reason: LocateFail | "stale" }> {
  let point: { latitude: number; longitude: number; accuracy?: number };
  try {
    point = await readBrowserPoint(input.geo);
  } catch (error) {
    if (input.ticket !== input.current()) return { ok: false, reason: "stale" };
    return { ok: false, reason: geoFail((error as GeoError | undefined)?.code) };
  }
  if (input.ticket !== input.current()) return { ok: false, reason: "stale" };
  const rounded = roundedPoint(point.latitude, point.longitude);
  let hit: PlaceLookup;
  try {
    hit = await input.lookup(rounded);
  } catch {
    if (input.ticket !== input.current()) return { ok: false, reason: "stale" };
    return { ok: false, reason: "unavailable" };
  }
  if (input.ticket !== input.current()) return { ok: false, reason: "stale" };
  if (!hit.ok) return { ok: false, reason: hit.reason };
  const next = applyAccuracy({ state: hit.state, district: hit.district }, point.accuracy);
  return { ok: true, place: next.place, approximate: next.approximate };
}
