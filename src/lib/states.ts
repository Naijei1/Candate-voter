import { GENERIC_MAP_HINTS, STATES, STATE_CODES, type FullStateConfig, type MapHints, type StateCode, type StateConfig } from "./site/states-registry";
export { ELECTION_OFFICE_SOURCE, STATE_CODES, type StateCode, type OfficialLink, type StateGuide, type FullGuideCode, type FullStateConfig, type FederalStateConfig, type StateConfig, type MapHints } from "./site/states-registry";

export const DEFAULT_STATE = "KY" satisfies StateCode;

export function stateConfig(): FullStateConfig;
export function stateConfig(code: typeof DEFAULT_STATE): FullStateConfig;
export function stateConfig(code: StateCode): StateConfig;
export function stateConfig(code: StateCode = DEFAULT_STATE): StateConfig {
  return STATES[code];
}

export function isStateCode(value: string): value is StateCode {
  return Object.prototype.hasOwnProperty.call(STATES, value);
}

export function stateFromParam(value: string | string[] | undefined | null): StateCode | null {
  const raw = (Array.isArray(value) ? value[0] : value)?.trim().toUpperCase() ?? "";
  return isStateCode(raw) ? raw : null;
}

export function enabledStates(): StateConfig[] {
  return STATE_CODES.map((code) => STATES[code]).filter((state) => state.enabled);
}

export function fullGuideStates(): FullStateConfig[] {
  return enabledStates().filter((state): state is FullStateConfig => state.guide === "full");
}

export function hasFullGuide(state: StateConfig): state is FullStateConfig {
  return state.guide === "full";
}

export function houseDistrictCodes(state: Pick<StateConfig, "houseDistricts">): string[] {
  if (state.houseDistricts === 1) return ["00"];
  return Array.from({ length: state.houseDistricts }, (_, index) => String(index + 1).padStart(2, "0"));
}

export function federalRaceIds(state: Pick<StateConfig, "code" | "cycle" | "houseDistricts">, cycle = state.cycle): string[] {
  return [
    `${cycle}-senate-${state.code}`,
    ...houseDistrictCodes(state).map((district) => `${cycle}-house-${state.code}-${district}`),
  ];
}

export function isFederalRaceIdFor(state: Pick<StateConfig, "code" | "houseDistricts">, raceId: string): boolean {
  const match = /^\d{4}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-(\d{2}))$/.exec(raceId);
  if (!match) return false;
  if (match[1]) return match[1] === state.code;
  return match[2] === state.code && houseDistrictCodes(state).includes(match[3]);
}

export function stateForFederalRaceId(raceId: string): StateConfig | null {
  const match = /^\d{4}-(?:senate|house)-([A-Z]{2})(?:-\d{2})?$/.exec(raceId);
  if (!match || !isStateCode(match[1])) return null;
  const state = STATES[match[1]];
  return isFederalRaceIdFor(state, raceId) ? state : null;
}

export function statePath(state: Pick<StateConfig, "slug">): string {
  return `/states/${state.slug}`;
}

export function mapHintsFor(postal: string): MapHints {
  return isStateCode(postal) ? STATES[postal].mapHints : GENERIC_MAP_HINTS;
}

export function houseDistrictDigitClass(state: Pick<StateConfig, "houseDistricts">): string | null {
  if (state.houseDistricts < 2 || state.houseDistricts > 9) return null;
  return `1-${state.houseDistricts}`;
}

export function mentionedHouseDistrict(message: string, state: Pick<StateConfig, "houseDistricts"> = stateConfig()): string | null {
  const digits = houseDistrictDigitClass(state);
  if (!digits) return null;
  const match = new RegExp(`\\bdistrict\\s+0?([${digits}])\\b`, "i").exec(message);
  return match?.[1] ?? null;
}
