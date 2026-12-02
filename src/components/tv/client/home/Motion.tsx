"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../../Icon";

/**
 * Wraps content that scrolls on its own. It stops off screen and in a hidden tab, stops on hover or focus (CSS),
 * never moves under reduced motion (CSS), and has a pause button for everyone else.
 */
export function MotionGroup({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let onScreen = true;
    const sync = () => setAway(document.hidden || !onScreen);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => ((onScreen = Boolean(entry?.isIntersecting)), sync())) : null;
    observer?.observe(node);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div ref={ref} className={`motion ${className}`} data-paused={paused || away ? "" : undefined}>
      <button className="motion-b" type="button" onClick={() => setPaused(!paused)}>
        <Icon name={paused ? "play" : "pause"} size="xs" />
        {paused ? `Play ${label}` : `Pause ${label}`}
      </button>
      {children}
    </div>
  );
}
