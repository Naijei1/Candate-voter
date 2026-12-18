import { parseCycle } from "./cycles";

export function regularSenateClass(cycle: number): 1 | 2 | 3 | null {
  if (parseCycle(String(cycle)) == null) return null;
  if (cycle % 6 === 2) return 1;
  if (cycle % 6 === 4) return 2;
  if (cycle % 6 === 0) return 3;
  return null;
}

const CLASS_STATES: Record<1 | 2 | 3, readonly string[]> = {
  1: [
    "AZ", "CA", "CT", "DE", "FL", "HI", "IN", "ME", "MD", "MA",
    "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NJ", "NM", "NY",
    "ND", "OH", "PA", "RI", "TN", "TX", "UT", "VT", "VA", "WA",
    "WV", "WI", "WY",
  ],
  2: [
    "AL", "AK", "AR", "CO", "DE", "GA", "ID", "IL", "IA", "KS",
    "KY", "LA", "ME", "MA", "MI", "MN", "MS", "MT", "NE", "NH",
    "NJ", "NM", "NC", "OK", "OR", "RI", "SC", "SD", "TN", "TX",
    "VA", "WV", "WY",
  ],
  3: [
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "FL", "GA", "HI",
    "ID", "IL", "IN", "IA", "KS", "KY", "LA", "MD", "MO", "NV",
    "NH", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "SC", "SD",
    "UT", "VT", "WA", "WI",
  ],
};

const CLASS_SETS: Record<1 | 2 | 3, ReadonlySet<string>> = {
  1: new Set(CLASS_STATES[1]),
  2: new Set(CLASS_STATES[2]),
  3: new Set(CLASS_STATES[3]),
};

export function statesInSenateClass(senateClass: 1 | 2 | 3): readonly string[] {
  return CLASS_STATES[senateClass];
}

export function senateSeatUp(state: string, cycle: number): boolean {
  const senateClass = regularSenateClass(cycle);
  if (senateClass == null) return false;
  return CLASS_SETS[senateClass].has(state);
}
