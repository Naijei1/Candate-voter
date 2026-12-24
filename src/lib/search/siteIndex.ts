import { CYCLE, enabledStates, expectedRaceById, stateConfig, statePath, type IndexEntry, type StateCode } from "../model";
import { allMembers, delegationFor, governorOf, hasGovernorRecord, inTerm, incomingSeats } from "../officials";
import { photoForIncomingSeat, photoForMember, photoForOffice } from "../photos";
import { expectedContests } from "../stateContests";
import { allRaces, kyBallot, siteIndex } from "../view";

function kentuckyIds(): Set<string> {
  const ids = new Set<string>();
  for (const race of allRaces()) {
    for (const person of race.people) ids.add(person.id);
    for (const person of kyBallot(race.raceId)?.people ?? []) {
      ids.add(person.id);
      if (person.fecCandidateId) ids.add(person.fecCandidateId);
      for (const id of person.alsoFecIds) ids.add(id);
    }
  }
  return ids;
}

function raceSubtitle(race: { office: string; state: string | null; district: string | null; cycle: number | null }): string {
  const year = race.cycle ?? CYCLE;
  if (race.office === "senate") return `${race.state} Senate · ${year} race`;
  const district = race.district === "00" ? "00" : String(Number(race.district));
  return `${race.state}-${district} · ${year} race`;
}

function memberSubtitle(member: { office: "senate" | "house"; district: number | null; state: StateCode }): string {
  const state = stateConfig(member.state);
  if (member.office === "senate") return `U.S. Senator, ${state.name}`;
  if (member.district) return `U.S. Representative, ${state.name} District ${member.district}`;
  return `U.S. Representative, ${state.name} at-large`;
}

function memberHref(member: { office: "senate" | "house"; district: number | null; state: StateCode }): string {
  const state = stateConfig(member.state);
  if (member.office === "senate" || member.state === "KY") return `${statePath(state)}#delegation`;
  return `/races/${state.cycle}-house-${member.state}-${String(member.district ?? 0).padStart(2, "0")}`;
}

function electSubtitle(seat: { office: "senate" | "house"; district: number | null; state: StateCode }): string {
  return `Member-elect, ${memberSubtitle(seat)}`;
}

function electRaceId(seat: { office: "senate" | "house"; district: number | null; state: StateCode }): string {
  if (seat.office === "senate") return `${CYCLE}-senate-${seat.state}`;
  return `${CYCLE}-house-${seat.state}-${String(seat.district ?? 0).padStart(2, "0")}`;
}

function kentuckyCandidateHref(seat: { office: "senate" | "house"; district: number | null; state: StateCode; name: string }): string | null {
  if (seat.state !== "KY") return null;
  const person = kyBallot(electRaceId(seat))?.people.find((row) => row.name.toLowerCase() === seat.name.toLowerCase());
  return person ? `/candidates/${person.id}` : null;
}

function electHref(seat: { office: "senate" | "house"; district: number | null; state: StateCode }): string {
  const raceId = electRaceId(seat);
  if (expectedRaceById(raceId)) return `/races/${raceId}`;
  return `${statePath(stateConfig(seat.state))}#delegation`;
}

export function fullIndex(now = new Date()): IndexEntry[] {
  const ky = kentuckyIds();
  const seated = new Set(allMembers().filter((member) => inTerm(member, now.getTime())).map((member) => member.bioguide));
  const officials: IndexEntry[] = [];
  for (const state of enabledStates()) {
    const delegation = delegationFor(state.code, now);
    for (const member of [...delegation.senators, ...delegation.representatives]) {
      if (member.fecIds.some((id) => ky.has(id))) continue;
      officials.push({ g: "Officials", t: member.name, s: memberSubtitle(member), h: memberHref(member), img: photoForMember(member)?.small ?? null });
    }
    const governor = governorOf(state.code);
    if (hasGovernorRecord(governor)) {
      officials.push({ g: "Officials", t: governor.name, s: `Governor, ${state.name}`, h: `${statePath(state)}#governor`, img: photoForOffice(`gov-${state.code}`, governor.name)?.small ?? null });
    }
  }
  for (const seat of incomingSeats()) {
    if (seat.kind !== "new" || !seat.name) continue;
    if (seat.bioguide && seated.has(seat.bioguide)) continue;
    if (kentuckyCandidateHref({ ...seat, name: seat.name })) continue;
    officials.push({ g: "Officials", t: seat.name, s: electSubtitle(seat), h: electHref(seat), img: photoForIncomingSeat(seat)?.small ?? null });
  }
  const races: IndexEntry[] = enabledStates().filter((state) => state.code !== "KY").flatMap((state) => expectedContests(state).map((race) => ({ g: "Races" as const, t: race.title, s: raceSubtitle(race), h: `/races/${race.raceId}`, i: "ballot" as const })));
  return [...siteIndex(), ...officials, ...races];
}
