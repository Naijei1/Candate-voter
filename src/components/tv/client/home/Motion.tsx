"use client";
import { Button } from "@/components/ui";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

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
    <div ref={ref} className={`motion relative ${className}`} data-paused={paused || away ? "" : undefined}>
      <Button className="motion-b" type="button" onClick={() => setPaused(!paused)}>
        <Icon name={paused ? "play" : "pause"} size="xs" />
        {paused ? `Play ${label}` : `Pause ${label}`}
      </Button>
      {children}
    </div>
  );
}
