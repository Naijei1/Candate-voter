export type ElectionPhase = "pre" | "day" | "post";
export type ClockState = { phase: ElectionPhase; cycle: number; target: number; next: number };

export function federalElectionDate(year: number) {
  const weekday = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  return new Date(Date.UTC(year, 10, 1 + ((9 - weekday) % 7 || 7)));
}

export function easternMidnightUtc(year: number, month: number, day: number) {
  const midnight = Date.UTC(year, month, day);
  const firstSunday = (m: number) => 1 + (7 - new Date(Date.UTC(year, m, 1)).getUTCDay()) % 7;
  const daylight = midnight > Date.UTC(year, 2, firstSunday(2) + 7)
    && midnight <= Date.UTC(year, 10, firstSunday(10));
  return midnight + (daylight ? 4 : 5) * 3600000;
}

export function electionDayWindow(year: number) {
  const day = federalElectionDate(year).getUTCDate();
  return { start: easternMidnightUtc(year, 10, day), end: easternMidnightUtc(year, 10, day + 1) };
}

export function clockState(now: number, cycle = 2026): ClockState {
  let next = cycle;
  let window = electionDayWindow(next);
  while (now >= window.end) {
    next += 2;
    window = electionDayWindow(next);
  }
  if (now >= window.start) return { phase: "day", cycle: next, next, target: window.end };
  return { phase: next === cycle ? "pre" : "post", cycle: next === cycle ? cycle : next - 2, next, target: window.start };
}

export function countdownParts(ms: number) {
  const total = Math.floor(Math.max(0, ms) / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor(total / 3600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60,
  };
}

export function phaseLabel(s: ClockState, certified: boolean) {
  if (s.phase === "day") return "Election Day Live";
  const date = `Nov ${federalElectionDate(s.next).getUTCDate()}, ${s.next}`;
  if (s.phase === "pre") return `Countdown to Election Day · ${date}`;
  const status = certified ? "Certified" : "Results pending certification";
  return `${s.cycle} General · ${status} · Next federal election ${date}`;
}
