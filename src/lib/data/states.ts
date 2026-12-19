const STATE_NAMES: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  PR: "Puerto Rico",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  VI: "U.S. Virgin Islands",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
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
