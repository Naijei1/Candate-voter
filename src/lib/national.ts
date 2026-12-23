import { enabledStates, federalAskQuestions, stateConfig } from "./model";
import { governmentSummary, incomingSeats } from "./officials";
import { expectedContests } from "./stateContests";
import { type Telemetry } from "./view";

export function nationalContestCount(): number {
  return enabledStates().reduce((total, state) => total + expectedContests(state).length, 0);
}

export function nationalTelemetry(): Telemetry {
  const states = enabledStates();
  const governments = states.reduce((total, state) => {
    const types = governmentSummary(state.code)?.byType ?? [];
    return total + types.reduce((sum, type) => sum + type.count, 0);
  }, 0);
  const counts: Array<[string, number]> = [
    ["States", states.length],
    ["Seats in Congress", incomingSeats().length],
    ["Local governments", governments],
    ["Federal races in 2026", nationalContestCount()],
  ];
  return counts.map(([label, count]) => ({ label, value: count.toLocaleString("en-US") }));
}

export function nationalQuestions(): string[] {
  return [
    federalAskQuestions(stateConfig("OH"))[0],
    federalAskQuestions(stateConfig("TX"))[1],
    federalAskQuestions(stateConfig("NY"))[2],
    federalAskQuestions(stateConfig("CA"))[3],
  ];
}
