import facts from "../../content/state-facts.json";

const STATE_NAMES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(facts).map(([code, row]) => [code, row.name])),
  DC: "District of Columbia",
  PR: "Puerto Rico",
  VI: "U.S. Virgin Islands",
  AS: "American Samoa",
  GU: "Guam",
  MP: "Northern Mariana Islands",
};

export function stateName(postal: string): string {
  return STATE_NAMES[postal] ?? postal;
}

export function isPostalState(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(STATE_NAMES, value);
}

export function stateOptions(): Array<{ postal: string; name: string }> {
  return Object.entries(STATE_NAMES).map(([postal, name]) => ({ postal, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function candidateStatesFromEnv(value = process.env.CANDATE_STATES): ReadonlySet<string> | undefined {
  if (!value?.trim()) return undefined;
  return new Set(value.split(",").map((state) => state.trim().toUpperCase()).filter(Boolean));
}

export function includesCandidateState(states: ReadonlySet<string> | undefined, state: string | null): boolean {
  return states === undefined || (state !== null && states.has(state));
}
