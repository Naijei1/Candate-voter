"use client";

import { useSyncExternalStore } from "react";
import { clockState, countdownParts, phaseLabel } from "@/lib/clock";

function subscribe(update: () => void) {
  let timer: number | undefined;
  function sync() {
    window.clearInterval(timer);
    if (!document.hidden) {
      update();
      timer = window.setInterval(update, 1000);
    }
  }
  document.addEventListener("visibilitychange", sync);
  sync();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", sync);
  };
}

const snapshot = () => Math.floor(Date.now() / 1000) * 1000;
const units = ["days", "hours", "minutes", "seconds"] as const;

export function ElectionClock({ cycle, certified }: { cycle: number; certified: boolean }) {
  const now = useSyncExternalStore(subscribe, snapshot, () => null);
  const state = now === null ? null : clockState(now, cycle);
  const parts = state && now !== null ? countdownParts(state.target - now) : null;
  const label = state ? phaseLabel(state, certified && state.cycle === cycle) : "Election clock";
  const caption = state?.phase === "day" ? "until midnight ET" : "";

  return <div className="clock">
    <div className="clock-phase">{state && <span className="pulse" />}{label}</div>
    <div className="clock-grid" aria-hidden="true">
      {units.map(unit => <div className="clock-cell" key={unit}>
        <b>{parts ? String(parts[unit]).padStart(2, "0") : "--"}</b>
        <span>{unit[0].toUpperCase() + unit.slice(1)}</span>
      </div>)}
    </div>
    <small>{caption}</small>
    <p className="sr">{parts && `${label}. ${parts.days} days, ${parts.hours} hours, ${parts.minutes} minutes${caption ? ` ${caption}` : ""}`}</p>
  </div>;
}
