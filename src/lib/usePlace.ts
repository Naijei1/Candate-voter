"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { districtFromPoint } from "./actions";
import {
  applyPlaceFocus, canShareLocation, failCopy, locatePlace, parseAskPlace, readAskPlace, writeAskPlace,
  type AskPlace, type LocateFail, type PlaceFocus,
} from "./askPlace";

export function usePlace() {
  const [place, setPlace] = useState<AskPlace | null>(null);
  const [approximate, setApproximate] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [chosen, setChosen] = useState(false);
  const [focusSeq, setFocusSeq] = useState(0);
  const ticket = useRef(0);
  const statusNode = useRef<HTMLParagraphElement>(null);
  const locateNode = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<PlaceFocus | null>(null);

  const focusNow = useCallback(() => {
    pendingFocus.current = applyPlaceFocus(pendingFocus.current, {
      status: statusNode.current,
      locate: locateNode.current,
    });
  }, []);

  const statusRef = useCallback((node: HTMLParagraphElement | null) => {
    statusNode.current = node;
    if (node) focusNow();
  }, [focusNow]);
  const locateRef = useCallback((node: HTMLButtonElement | null) => {
    locateNode.current = node;
    if (node) focusNow();
  }, [focusNow]);

  const requestFocus = useCallback((target: PlaceFocus) => {
    pendingFocus.current = target;
    setFocusSeq(n => n + 1);
  }, []);

  const halt = useCallback(() => {
    ticket.current += 1;
    setLocating(false);
  }, []);

  const refresh = useCallback(() => {
    const saved = readAskPlace();
    if (saved) {
      setPlace(saved);
      setApproximate(saved.approximate === true);
      setStatus("Location connected");
      setError(null);
      return;
    }
    setPlace(null);
    setApproximate(false);
    setStatus("");
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    focusNow();
  }, [focusSeq, place, error, locating, focusNow]);

  const fail = useCallback((reason: LocateFail) => {
    const message = failCopy(reason);
    setError(message);
    setStatus(message);
    requestFocus("locate");
  }, [requestFocus]);

  const locate = useCallback(async () => {
    const secure = typeof window !== "undefined" && window.isSecureContext;
    if (!canShareLocation(typeof navigator === "undefined" ? undefined : navigator, secure)) {
      fail("unsupported");
      return;
    }
    halt();
    const next = ticket.current;
    setLocating(true);
    setError(null);
    setStatus("Finding your district…");
    const result = await locatePlace({
      ticket: next,
      current: () => ticket.current,
      geo: navigator.geolocation,
      lookup: point => districtFromPoint(point),
    });
    if (next !== ticket.current) return;
    setLocating(false);
    if (!result.ok) {
      if (result.reason === "stale") return;
      fail(result.reason);
      return;
    }
    const stored = { ...result.place, ...(result.approximate ? { approximate: true } : {}) };
    writeAskPlace(stored);
    setPlace(stored);
    setApproximate(result.approximate);
    setChosen(true);
    setError(null);
    setStatus("Location connected");
    requestFocus("status");
  }, [fail, halt, requestFocus]);

  const disconnect = useCallback(() => {
    halt();
    writeAskPlace(null);
    setPlace(null);
    setApproximate(false);
    setChosen(false);
    setError(null);
    setStatus("");
    requestFocus("locate");
  }, [halt, requestFocus]);

  const connect = useCallback((next: AskPlace) => {
    const found = parseAskPlace(next);
    if (!found) return;
    halt();
    writeAskPlace(found);
    setPlace(found);
    setApproximate(found.approximate === true);
    setChosen(true);
    setError(null);
    setStatus("Location connected");
  }, [halt]);

  return { place, approximate, locating, error, status, chosen, statusRef, locateRef, locate, disconnect, connect, refresh };
}

export type PlaceController = ReturnType<typeof usePlace>;
export type { AskPlace, LocateFail };
