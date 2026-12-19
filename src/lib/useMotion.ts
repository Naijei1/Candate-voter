"use client";
import { useRef, useState, useEffect, type RefObject } from "react";
import { shouldPlayFilm } from "./model";
export function useOffscreen(ref: RefObject<HTMLDivElement | null>) {
  const [away, setAway] = useState(false); useEffect(() => {
    const node = ref.current; if (!node) return; let onScreen = true; const sync = () => setAway(document.hidden || !onScreen);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => ((onScreen = Boolean(entry?.isIntersecting)), sync())) : null; observer?.observe(node);
    document.addEventListener("visibilitychange", sync); return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [ref]);
  return away;
}
function prefersReducedMotion(): boolean { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
function saveData(): boolean { const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; }; }).connection; return Boolean(connection?.saveData) || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g"; }
export function useFilm(targetId: string) {
  const videoRef = useRef<HTMLVideoElement>(null); const [load, setLoad] = useState(false); const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false); const wantedRef = useRef(false); wantedRef.current = wanted; useEffect(() => {
    const auto = !prefersReducedMotion() && !saveData(); if (!auto) return;
    const start = () => { setLoad(true); setWanted(true); }; const idle = window.requestIdleCallback?.bind(window); if (idle) { const id = idle(start, { timeout: 1200 }); return () => window.cancelIdleCallback(id); }
    const timer = window.setTimeout(start, 300); return () => window.clearTimeout(timer);
  }, []); useEffect(() => {
    const video = videoRef.current; const stage = document.getElementById(targetId);
    if (!video || !stage) return; video.muted = true; let onScreen = true;
    const sync = () => { if (wantedRef.current && shouldPlayFilm({ tabHidden: document.hidden, heroOnScreen: onScreen })) void video.play().catch(() => setPlaying(false)); else video.pause(); };
    const observer = new IntersectionObserver(([entry]) => { onScreen = Boolean(entry?.isIntersecting); sync(); }, { threshold: 0.2 },); observer.observe(stage); document.addEventListener("visibilitychange", sync);
    sync(); return () => { observer.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [load, wanted, targetId]);
  return { videoRef, load, playing, setPlaying, toggle() {
    setLoad(true);
    setWanted(!playing);
    if (playing) videoRef.current?.pause();
  } };
}
