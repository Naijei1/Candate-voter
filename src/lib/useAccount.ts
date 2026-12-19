"use client";
import { clearSavedKey, savedTargets, toast } from "@/lib/device";
import { Target, deviceKey, loadFollows, matches, withBasePath, writeFollow } from "@/lib/site";
import { createContext, useCallback, useEffect, useRef, useState } from "react";
export type ClientSession = { signedIn: boolean; email: string | null; admin: boolean; };

type SessionValue = ClientSession & { clearSession: () => void; refreshSession: () => Promise<void>; follows: Target[] | null; pending: boolean; updateFollow: (target: Target, name: string, on: boolean) => Promise<string | null>; };

const EMPTY: ClientSession = { signedIn: false, email: null, admin: false };
export const SessionContext = createContext<SessionValue>({ ...EMPTY, clearSession: () => {}, refreshSession: async () => {}, follows: null, pending: false, updateFollow: async () => "Watchlist unavailable.", });

export function useAccount() {
  const [session, setSession] = useState<ClientSession>(EMPTY);
  const [follows, setFollows] = useState<Target[] | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const generation = useRef(0);
  const lastCheck = useRef(0);
  const clearSession = useCallback(() => { generation.current += 1; setSession(EMPTY); }, []);
  const refreshSession = useCallback(async () => {
    lastCheck.current = Date.now();
    const mine = ++generation.current;
    try {
      const response = await fetch(withBasePath("/api/auth/session"), { cache: "no-store" });
      if (response.status === 401 || response.status === 403) { if (mine === generation.current) setSession(EMPTY); return; }
      if (!response.ok) return;
      const body: ClientSession = await response.json();
      if (mine === generation.current) setSession(body.signedIn ? body : EMPTY);
    } catch { }
  }, []);

  useEffect(() => {
    const check = () => { if (document.visibilityState === "visible" && Date.now() - lastCheck.current >= 30000) void refreshSession(); };
    void refreshSession();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      generation.current++;
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refreshSession]);

  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setFollows(null);
    pendingRef.current = false;
    setPending(false);
    if (!session.signedIn) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    pendingRef.current = true;
    setPending(true);
    loadFollows(savedTargets, signal, (item) => clearSavedKey(deviceKey(item))).then(({ follows, error }) => {
      if (signal.aborted) return;
      setFollows(follows);
      if (error) toast(error);
    }).catch(() => { if (!signal.aborted) toast("Could not load your watchlist."); }).finally(() => { if (!signal.aborted) { pendingRef.current = false; setPending(false); } });
    return () => controller.abort();
  }, [session.signedIn, session.email]);

  async function updateFollow(target: Target, _name: string, on: boolean) {
    const signal = active.current?.signal;
    if (!follows || pendingRef.current || !signal || signal.aborted) return "Watchlist unavailable. Please reload.";
    pendingRef.current = true;
    setPending(true);
    let previous: Target[] | null = null;
    setFollows((current) => {
      previous = current;
      if (!current) return current;
      return on ? (current.some(matches(target)) ? current : [...current, target]) : current.filter((item) => !matches(target)(item));
    });
    const error = await writeFollow(target, on);
    if (signal.aborted) return "Your session changed.";
    if (error) setFollows(previous); else if (!on) clearSavedKey(deviceKey(target));
    pendingRef.current = false;
    setPending(false);
    return error;
  }

  return { ...session, clearSession, refreshSession, follows, pending, updateFollow };
}

export function followHref(follow: Target, states: Record<string, string>): string | null {
  if (follow.targetType === "race") return `/races/${follow.targetId}`;
  if (follow.targetType === "candidate") return `/candidates/${follow.targetId}`;
  if (follow.targetType === "jurisdiction" && states[follow.targetId.toUpperCase()]) return `/states/${follow.targetId.toLowerCase()}`;
  return null; }

export function useAlerts(loadError: boolean, emailEnabled: boolean | null) {
  const [message, setMessage] = useState<string | null>(loadError ? "Watchlist unavailable." : null);
  const [alerts, setAlerts] = useState(emailEnabled); const [busy, setBusy] = useState(false);

  async function toggleAlerts() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(withBasePath("/api/alerts/email"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: !alerts }), });
      if (!response.ok) throw new Error("Alert update unavailable");
      setAlerts(!alerts);
      if (!alerts) setMessage("Check your email to confirm alerts.");
    } catch { setMessage("Could not update email alerts."); } finally { setBusy(false); } }

  return { alerts, busy, toggleAlerts, message, setMessage };
}
