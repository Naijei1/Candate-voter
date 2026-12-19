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
    <div ref={ref} className={`motion relative [&[data-paused]_.belt-track]:[animation-play-state:paused] [&:hover_.belt-track]:[animation-play-state:paused] [&:focus-within_.belt-track]:[animation-play-state:paused] ${className}`} data-paused={paused || away ? "" : undefined}>
      <Button className="motion-b inline-flex items-center gap-[6px] [padding:0_12px] rounded-[999px] [border:1px_solid_var(--border-strong)] [background:var(--surface)] text-(--text) [font:600_14px/1_var(--sans)] cursor-pointer [&:hover]:[border-color:#fff] motion-reduce:hidden min-h-[44px]" type="button" onClick={() => setPaused(!paused)}>
        <Icon name={paused ? "play" : "pause"} size="xs" />
        {paused ? `Play ${label}` : `Pause ${label}`}
      </Button>
      {children}
    </div>
  );
}
