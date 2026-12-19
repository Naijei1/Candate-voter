"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { withBasePath } from "@/lib/base-path";

import { deviceKey, loadFollows, matches, writeFollow, type Target } from "@/lib/users/follow-keys";
import { savedTargets, setSaved, toast } from "../tv/client/device";

export type ClientSession = {
  signedIn: boolean;
  email: string | null;
  admin: boolean;
};

type SessionValue = ClientSession & {
  clearSession: () => void;
  refreshSession: () => Promise<void>;
  follows: Target[] | null;
  pending: boolean;
  updateFollow: (target: Target, name: string, on: boolean) => Promise<string | null>;
};

const EMPTY: ClientSession = { signedIn: false, email: null, admin: false };
const SessionContext = createContext<SessionValue>({
  ...EMPTY,
  clearSession: () => {},
  refreshSession: async () => {},
  follows: null,
  pending: false,
  updateFollow: async () => "Watchlist unavailable.",
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ClientSession>(EMPTY);
  const [follows, setFollows] = useState<Target[] | null>(null);
  const [pending, setPending] = useState(false);
  const generation = useRef(0);
  const lastCheck = useRef(0);
  const clearSession = useCallback(() => {
    generation.current += 1;
    setSession(EMPTY);
  }, []);
  const refreshSession = useCallback(async () => {
    lastCheck.current = Date.now();
    const mine = ++generation.current;
    try {
      const response = await fetch(withBasePath("/api/auth/session"), { cache: "no-store" });
      if (!response.ok) return;
      const body: ClientSession = await response.json();
      if (mine === generation.current) setSession(body.signedIn ? body : EMPTY);
    } catch {
    }
  }, []);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck.current >= 30000) void refreshSession();
    };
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
    setPending(false);
    if (!session.signedIn) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setPending(true);
    loadFollows(savedTargets, signal).then(({ follows, error }) => {
      if (signal.aborted) return;
      setFollows(follows);
      if (error) toast(error);
    }).catch(() => {
      if (!signal.aborted) toast("Could not load your watchlist.");
    }).finally(() => {
      if (!signal.aborted) setPending(false);
    });
    return () => controller.abort();
  }, [session.signedIn, session.email]);

  async function updateFollow(target: Target, name: string, on: boolean) {
    const signal = active.current?.signal;
    if (!follows || pending || !signal || signal.aborted) return "Watchlist unavailable. Please reload.";
    setPending(true);
    setFollows(on ? [...follows, target] : follows.filter((item) => !matches(target)(item)));
    const error = await writeFollow(target, on);
    if (signal.aborted) return "Your session changed.";
    if (error) setFollows(follows);
    else setSaved(deviceKey(target), name, target.targetType, on);
    setPending(false);
    return error;
  }

  return <SessionContext.Provider value={{ ...session, clearSession, refreshSession, follows, pending, updateFollow }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  return useContext(SessionContext);
}
