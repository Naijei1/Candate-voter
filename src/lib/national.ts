import { enabledStates, federalAskQuestions, stateConfig } from "./model";
import { governmentSummary, incomingSeats } from "./officials";
import { allPeople, type Telemetry } from "./view";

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
    ["Kentucky ballot candidates", allPeople().length],
  ];
  return counts.map(([label, count]) => ({ label, value: count.toLocaleString("en-US") }));
}

export function nationalQuestions(): string[] {
  return [
    federalAskQuestions(stateConfig("OH"))[0],
    federalAskQuestions(stateConfig("TX"))[1],
    federalAskQuestions(stateConfig("NY"))[2],
    federalAskQuestions(stateConfig("KY"))[3],
  ];
}
