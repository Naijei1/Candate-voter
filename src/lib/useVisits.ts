"use client";
import { isGoatCounterHostname, normalizeBasePath, normalizeGoatCounterPath, sendCityPageview, withBasePath } from "@/lib/site";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
export function useVisits() { const path = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let active = true;
    void navigator.serviceWorker.register(withBasePath("/sw.js")).then(() => navigator.serviceWorker.ready).then(({ active: worker }) => { if (!active) return; worker?.postMessage({ type: "visit", resources: performance.getEntriesByType("resource").map(({ name }) => name) }); }).catch(() => undefined);
    return () => { active = false; }; }, [path]);
  return null; }

type Pageview = { path: string; title: string; event: false; referrer: string };

declare global { interface Window { goatcounter?: { no_onload: boolean; allow_local: boolean; count?: (pageview: Pageview) => void; }; } }

const basePath = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);

export function usePageviews() { const pathname = usePathname();
  const [enabled, setEnabled] = useState(false); const [ready, setReady] = useState(false);
  const lastPath = useRef<string | null>(null); const pending = useRef<string[]>([]);

  useEffect(() => {
    const { hostname, protocol } = window.location;
    if (protocol === "file:" || !isGoatCounterHostname(hostname)) return;
    window.goatcounter ??= { no_onload: true, allow_local: false }; setEnabled(true); }, []);

  useEffect(() => {
    if (!enabled || pathname == null) return;
    const path = normalizeGoatCounterPath(window.location.pathname, basePath);
    if (lastPath.current !== path) { lastPath.current = path; pending.current.push(path); sendCityPageview(path, window); }

    const counter = window.goatcounter;
    if (!ready || !counter?.count) return;
    for (const queuedPath of pending.current.splice(0)) { counter.count({ path: queuedPath, title: "THE VOTE", event: false, referrer: "" }); } }, [enabled, pathname, ready]); return { enabled, setReady }; }
