"use client";
import { Button } from "@/components/ui";

import { useEffect, useRef, useState } from "react";
import { shouldPlayFilm } from "@/lib/site/film";
import { withBasePath } from "@/lib/base-path";
import { Icon } from "@/components/ui/Icon";

const MP4 = "/video/vote-hero.mp4";
const WEBM = "/video/vote-hero.webm";
const POSTER = "/video/vote-hero.jpg";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function saveData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData) || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g";
}

export function HeroFilm({ targetId }: { targetId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const wantedRef = useRef(false);
  wantedRef.current = wanted;

  useEffect(() => {
    const auto = !prefersReducedMotion() && !saveData();
    if (!auto) return;
    const start = () => {
      setLoad(true);
      setWanted(true);
    };
    const idle = window.requestIdleCallback?.bind(window);
    if (idle) {
      const id = idle(start, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(start, 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const stage = document.getElementById(targetId);
    if (!video || !stage) return;
    video.muted = true;
    let onScreen = true;
    const sync = () => {
      if (wantedRef.current && shouldPlayFilm({ tabHidden: document.hidden, heroOnScreen: onScreen })) void video.play().catch(() => setPlaying(false));
      else video.pause();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = Boolean(entry?.isIntersecting);
        sync();
      },
      { threshold: 0.2 },
    );
    observer.observe(stage);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [load, wanted, targetId]);

  return (
    <>
      <div className="hf absolute [inset:0] z-[-1]" aria-hidden="true">
        <img className="hf-poster absolute [inset:0] w-full h-full object-cover [filter:saturate(1.15)_contrast(1.06)_brightness(1.22)]" src={withBasePath(POSTER)} alt="" fetchPriority="high" />
        {load ? (
          <video ref={videoRef} className="hf-video absolute [inset:0] w-full h-full object-cover [filter:saturate(1.15)_contrast(1.06)_brightness(1.22)]" poster={withBasePath(POSTER)} muted loop playsInline preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
            <source src={withBasePath(WEBM)} type="video/webm" />
            <source src={withBasePath(MP4)} type="video/mp4" />
          </video>
        ) : null}
        <div className="hf-shade [background:radial-gradient(ellipse_60%_56%_at_50%_52%,_rgb(20_23_26_/_74%),_rgb(20_23_26_/_50%)_55%,_rgb(20_23_26_/_0%)_100%),_linear-gradient(90deg,_rgb(211_47_66_/_18%),_rgb(211_47_66_/_0%)_36%,_rgb(47_99_216_/_0%)_64%,_rgb(47_99_216_/_18%)),_linear-gradient(180deg,_rgb(20_23_26_/_30%)_0%,_rgb(20_23_26_/_10%)_38%,_rgb(20_23_26_/_50%)_78%,_#14171A_100%)] absolute inset-0" />
      </div>
      <Button
        className="hf-toggle absolute inline-flex items-center gap-[8px] min-h-[44px] [padding:0_16px] rounded-[999px] [border:1px_solid_rgb(var(--fg-rgb)_/_55%)] [background:rgb(20_23_26_/_70%)] text-(--text) [font:600_16px/1_var(--sans)] cursor-pointer [--focus:#FFFFFF] [&:hover]:[background:rgb(20_23_26_/_90%)] [@media(max-width:760px)]:left-[12px] [@media(max-width:760px)]:bottom-[12px] [left:max(var(--gutter),_calc((100%_-_var(--content))_/_2))] bottom-[28px]"
        type="button"
        onClick={() => {
          setLoad(true);
          setWanted(!playing);
          if (playing) videoRef.current?.pause();
        }}
      >
        <Icon name={playing ? "pause" : "play"} size="sm" />
        {playing ? "Pause film" : "Play film"}
      </Button>
    </>
  );
}
