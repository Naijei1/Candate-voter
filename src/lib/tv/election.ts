import { calendarDay, longDayLabel } from "@/lib/format";
import { stateConfig, type StateConfig } from "@/lib/states";

export type ElectionStatus = { over: boolean; day: string; text: string };

export function electionStatus(state: StateConfig = stateConfig(), now: Date = new Date()): ElectionStatus {
  const today = calendarDay(now, state.displayTimeZone);
  const day = longDayLabel(state.generalElection);
  if (today > state.generalElection) return { over: true, day, text: `${state.name}’s general election was ${day}. It is over.` };
  if (today === state.generalElection) return { over: false, day, text: `Today is election day in ${state.name}: ${day}.` };
  return { over: false, day, text: `${state.name}’s general election is ${day}.` };
}

export function heroLine(state: StateConfig = stateConfig(), resultsShown = false, now: Date = new Date()): string {
  const status = electionStatus(state, now);
  const lead = `${state.name}, ${state.cycle}.`;
  if (status.over) return `${lead} The election is over. Pick your county to see who ${resultsShown ? "won" : "ran"}.`;
  return `${lead} Pick your county to see who is running.`;
}
