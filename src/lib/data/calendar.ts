import type { Race } from "../types";

export function isPresidentialElectionYear(year: number): boolean {
  return year % 4 === 0;
}

export function isMidtermCycle(year: number): boolean {
  return year % 2 === 0 && !isPresidentialElectionYear(year);
}

export type BallotRole =
  | "presidential-general"
  | "out-of-cycle-presidential-filing"
  | "federal-contest";

export type ContestAnnotation = {
  ballotRole: BallotRole;
  ballotNote: string | null;
};

export type CycleCalendar = {
  cycle: number;
  presidentialGeneralElection: boolean;
  midterm: boolean;
  onBallot: Array<"president" | "senate" | "house">;
  note: string | null;
};

export function leadSentences(cycle: number): string[] {
  if (isMidtermCycle(cycle)) {
    return [
      `${cycle} is a midterm year.`,
      "Federal contests on the ballot are U.S. Senate and U.S. House.",
      "There is no presidential general election.",
    ];
  }
  if (!isPresidentialElectionYear(cycle)) {
    return [
      `${cycle} is not a presidential election year.`,
      "There is no presidential general election.",
      "Federal contests that can appear are U.S. Senate and U.S. House, including special elections when a filing uses this year.",
    ];
  }
  return [
    `${cycle} is a presidential election year.`,
    "Federal contests on the ballot are President, U.S. Senate, and U.S. House.",
  ];
}

export function cycleCalendar(cycle: number): CycleCalendar {
  const presidentialGeneralElection = isPresidentialElectionYear(cycle);
  return {
    cycle,
    presidentialGeneralElection,
    midterm: isMidtermCycle(cycle),
    onBallot: presidentialGeneralElection
      ? ["president", "senate", "house"]
      : ["senate", "house"],
    note: presidentialContestNote(cycle),
  };
}

export function contestAnnotation(race: Pick<Race, "office" | "cycle">): ContestAnnotation {
  if (race.office !== "president") {
    return { ballotRole: "federal-contest", ballotNote: null };
  }
  if (race.cycle != null && isPresidentialElectionYear(race.cycle)) {
    return { ballotRole: "presidential-general", ballotNote: null };
  }
  const cycle = race.cycle;
  return {
    ballotRole: "out-of-cycle-presidential-filing",
    ballotNote:
      cycle == null
        ? "This stored presidential race has no election year. It is not a general-election contest."
        : presidentialContestNote(cycle),
  };
}

export function upcomingRaceRank(race: Pick<Race, "office" | "cycle">): number {
  if (race.office === "president") {
    if (race.cycle != null && isPresidentialElectionYear(race.cycle)) return 0;
    return 3;
  }
  if (race.office === "senate") return 1;
  return 2;
}

export function presidentialContestNote(cycle: number): string | null {
  if (isPresidentialElectionYear(cycle)) return null;
  if (isMidtermCycle(cycle)) {
    return `${cycle} is a midterm year. There is no presidential general election. A stored presidential Form 2 for this cycle is an early or out-of-cycle filing, not the general election.`;
  }
  return `${cycle} is not a presidential election year. A stored presidential Form 2 for this cycle is an early, odd-year, or out-of-cycle filing, not the general election.`;
}
