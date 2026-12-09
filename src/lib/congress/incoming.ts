import data from "../../../data/incoming-congress-120.json";
import { certifiedWinner, generalResult } from "../site/certified-results";
import type { StateCode } from "../states";
import type { CongressMember } from "./legislators";
import { allMembers } from "./officeholders";

/**
 * The 120th Congress, which takes office Jan. 3, 2027.
 *
 * Seat by seat, with the source of each result:
 *  - Kentucky: certified results in data/ky-certified-results.json (State Board of Elections).
 *  - Senators whose terms run past 2026: the congress-legislators member list.
 *  - Every other seat: Luke Wyatt's research workbook, unofficial until the state certifies.
 *  - Seats the workbook marks TBD stay "Result pending". Nothing is filled in by guesswork.
 *
 * After the new Congress is sworn in, the weekly congress-legislators sync takes over and
 * `incomingPhase` stops showing this list once the synced member list has the new terms.
 */

export type IncomingStatus = "certified" | "unofficial" | "continuing" | "pending";
export type IncomingKind = "new" | "reelected" | "continuing" | "pending";

export type IncomingSeat = {
  state: StateCode;
  office: "senate" | "house";
  /** House district number. `0` is an at-large seat. Null for senators. */
  district: number | null;
  senateClass: number | null;
  /** Null while the result is pending. */
  name: string | null;
  party: string | null;
  bioguide: string | null;
  kind: IncomingKind;
  status: IncomingStatus;
  /** ISO date the state certified, when it has. */
  certifiedOn?: string;
  /** Year the term ends, when known. */
  termEndsYear: number | null;
  note: string | null;
  /** Id of an entry in `INCOMING_SOURCES`. */
  source: string;
};

export type IncomingSource = { id: string; name: string; basis: string; url: string | null };

type Dataset = {
  congress: number;
  convenes: string;
  asOf: string;
  sources: IncomingSource[];
  delegatesLeftOut: string[];
  seats: unknown[];
};

const DATASET = data as unknown as Dataset;

export const INCOMING = {
  congress: DATASET.congress,
  convenes: DATASET.convenes,
  /** Instant the new Congress begins: noon Eastern on Jan. 3, matching the member term cut-over. */
  convenesAt: Date.parse(`${DATASET.convenes}T17:00:00Z`),
  asOf: DATASET.asOf,
  delegatesLeftOut: DATASET.delegatesLeftOut,
} as const;

export const INCOMING_SOURCES: readonly IncomingSource[] = DATASET.sources;

export const INCOMING_HEADING = "Incoming Congress (takes office Jan 3, 2027)";
export const MEMBERS_ELECT_HEADING = "Members-elect (unofficial until certified)";

function tokens(name: string): string[] {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
}

function partyFromBallot(party: string | undefined): string | null {
  if (!party) return null;
  if (/^democrat/i.test(party)) return "Democratic";
  if (/^republican/i.test(party)) return "Republican";
  return party.replace(/ Party$/i, "");
}

function kentuckyRaceId(seat: Pick<IncomingSeat, "office" | "district">): string {
  return seat.office === "senate" ? "2026-senate-KY" : `2026-house-KY-${String(seat.district ?? 0).padStart(2, "0")}`;
}

/** Kentucky seats take the certified winner from data/ky-certified-results.json. */
function withKentuckyCertified(seat: IncomingSeat): IncomingSeat {
  // Only seats on the 2026 ballot: Kentucky's Class 3 senator's term is not up.
  if (seat.state !== "KY" || seat.status === "continuing") return seat;
  const result = generalResult(kentuckyRaceId(seat));
  const winner = result?.status === "certified" ? certifiedWinner(result) : null;
  if (!result || result.status !== "certified" || !winner) return seat;
  const sheet = seat.name ? tokens(seat.name) : [];
  const certified = tokens(winner.name);
  const sameAsSheet = sheet.length > 0 && sheet.every((token) => certified.includes(token));
  return {
    ...seat,
    name: sameAsSheet && seat.name ? seat.name : winner.name,
    party: partyFromBallot(winner.party) ?? seat.party,
    bioguide: sameAsSheet ? seat.bioguide : null,
    status: "certified",
    certifiedOn: result.certificationDate,
    source: "ky-sbe",
  };
}

let cached: IncomingSeat[] | null = null;

/** All 535 seats of the 120th Congress for the 50 states, in state, Senate-then-House order of the data file. */
export function incomingSeats(): readonly IncomingSeat[] {
  cached ??= (DATASET.seats as unknown as IncomingSeat[]).map(withKentuckyCertified);
  return cached;
}

export type IncomingDelegation = { state: StateCode; senators: IncomingSeat[]; representatives: IncomingSeat[] };

export function incomingFor(state: StateCode): IncomingDelegation {
  const seats = incomingSeats().filter((seat) => seat.state === state);
  return {
    state,
    senators: seats.filter((seat) => seat.office === "senate").sort((a, b) => (a.senateClass ?? 0) - (b.senateClass ?? 0)),
    representatives: seats.filter((seat) => seat.office === "house").sort((a, b) => (a.district ?? 0) - (b.district ?? 0)),
  };
}

export function incomingSource(id: string): IncomingSource | null {
  return INCOMING_SOURCES.find((source) => source.id === id) ?? null;
}

export type IncomingCounts = { total: number; certified: number; unofficial: number; continuing: number; pending: number };

export function incomingCounts(seats: readonly IncomingSeat[] = incomingSeats()): IncomingCounts {
  const count = (status: IncomingStatus) => seats.filter((seat) => seat.status === status).length;
  return { total: seats.length, certified: count("certified"), unofficial: count("unofficial"), continuing: count("continuing"), pending: count("pending") };
}

/** "U.S. Senator, Class 2" or "U.S. Representative, District 3" or "U.S. Representative, at-large". */
export function incomingSeatLabel(seat: Pick<IncomingSeat, "office" | "district" | "senateClass">): string {
  if (seat.office === "senate") return seat.senateClass ? `U.S. Senator, Class ${seat.senateClass}` : "U.S. Senator";
  return seat.district ? `U.S. Representative, District ${seat.district}` : "U.S. Representative, at-large";
}

/** The short chip text for one seat. Never claims more than the source does. */
export function incomingStatusLabel(seat: IncomingSeat): string {
  if (seat.status === "pending") return "Result pending";
  if (seat.status === "certified") return "Certified";
  if (seat.status === "continuing") return "Continuing senator";
  return "Unofficial";
}

/** Whether a current member (from the weekly sync) already holds this incoming seat in the new Congress. */
function seated(seat: IncomingSeat, members: readonly CongressMember[]): boolean {
  return members.some((member) => {
    if (member.state !== seat.state || member.office !== seat.office) return false;
    if (Date.parse(`${member.termEnd}T17:00:00Z`) <= INCOMING.convenesAt) return false;
    return seat.office === "house" ? (member.district ?? 0) === (seat.district ?? 0) : member.senateClass === seat.senateClass || member.bioguide === seat.bioguide;
  });
}

export type IncomingPhase =
  /** Before Jan. 3, 2027: show the incoming Congress. */
  | { phase: "incoming" }
  /** Sworn in, but the weekly member sync has not caught up yet. */
  | { phase: "sworn-in"; seated: number; decided: number }
  /** The synced member list has the new terms; the list below is retired. */
  | { phase: "handed-over"; seated: number; decided: number };

/**
 * `handed-over` once at least 90% of the decided seats have a synced member whose term runs past Jan. 3, 2027.
 * Seats still pending (a runoff, a vacancy) do not hold the handover back.
 */
export function incomingPhase(now = new Date(), members: readonly CongressMember[] = allMembers(), seats: readonly IncomingSeat[] = incomingSeats()): IncomingPhase {
  if (now.getTime() < INCOMING.convenesAt) return { phase: "incoming" };
  const decided = seats.filter((seat) => seat.status !== "pending");
  const count = decided.filter((seat) => seated(seat, members)).length;
  return count >= Math.ceil(decided.length * 0.9) ? { phase: "handed-over", seated: count, decided: decided.length } : { phase: "sworn-in", seated: count, decided: decided.length };
}

/** What the weekly sync logs once the new Congress has convened. Null before Jan. 3, 2027. */
export function incomingHandoverMessage(members: readonly CongressMember[], now = new Date()): string | null {
  const phase = incomingPhase(now, members);
  if (phase.phase === "incoming") return null;
  if (phase.phase === "handed-over") {
    return `Incoming Congress: ${phase.seated} of ${phase.decided} decided seats are now in the synced member list. The "Incoming Congress" sections hide themselves; data/incoming-congress-120.json and docs/incoming-congress.md can be deleted.`;
  }
  return `Incoming Congress: the 120th Congress has convened, but only ${phase.seated} of ${phase.decided} decided seats are in the synced member list yet. The "Incoming Congress" sections stay until the next sync.`;
}
