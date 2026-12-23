"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { districtFromPoint, findRacesByZip } from "./actions";
import {
  applyPlaceFocus, canShareLocation, failCopy, locatePlace, PLACE_COPY, placeFromState, placeFromZip, readAskPlace, writeAskPlace,
  type AskPlace, type LocateFail, type PlaceFocus,
} from "./askPlace";
import { CYCLE, normalizeZip } from "./client";

export function usePlace() {
  const [place, setPlace] = useState<AskPlace | null>(null);
  const [approximate, setApproximate] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pendingZip, setPendingZip] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [chosen, setChosen] = useState(false);
  const [focusSeq, setFocusSeq] = useState(0);
  const ticket = useRef(0);
  const zipRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const locateRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<PlaceFocus | null>(null);

  const requestFocus = useCallback((target: PlaceFocus) => {
    pendingFocus.current = target;
    setFocusSeq(n => n + 1);
  }, []);

  const halt = useCallback(() => {
    ticket.current += 1;
    setLocating(false);
    setPendingZip(false);
  }, []);

  useEffect(() => {
    const saved = readAskPlace();
    if (saved) {
      setPlace(saved);
      setApproximate(saved.approximate === true);
      setStatus("Location connected");
    }
  }, []);

  useEffect(() => {
    pendingFocus.current = applyPlaceFocus(pendingFocus.current, {
      status: statusRef.current,
      zip: zipRef.current,
      locate: locateRef.current,
      toggle: toggleRef.current,
    });
  }, [focusSeq, place, fallback, error, approximate, chosen]);

  const openFallback = useCallback((message: string | null) => {
    setFallback(true);
    setError(message);
    setStatus("");
    requestFocus("zip");
  }, [requestFocus]);

  const locate = useCallback(async () => {
    const secure = typeof window !== "undefined" && window.isSecureContext;
    if (!canShareLocation(typeof navigator === "undefined" ? undefined : navigator, secure)) {
      openFallback(failCopy("unsupported"));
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
      openFallback(failCopy(result.reason));
      return;
    }
    const stored = { ...result.place, ...(result.approximate ? { approximate: true } : {}) };
    writeAskPlace(stored);
    setPlace(stored);
    setApproximate(result.approximate);
    setChosen(true);
    setFallback(false);
    setError(null);
    setStatus("Location connected");
    requestFocus("status");
  }, [halt, openFallback, requestFocus]);

  const disconnect = useCallback(() => {
    halt();
    writeAskPlace(null);
    setPlace(null);
    setApproximate(false);
    setChosen(false);
    setFallback(false);
    setError(null);
    setStatus("");
    requestFocus("locate");
  }, [halt, requestFocus]);

  const close = useCallback(() => {
    halt();
    setFallback(false);
    setError(null);
    setStatus("");
    requestFocus("toggle");
  }, [halt, requestFocus]);

  const toggle = useCallback(() => {
    if (fallback) {
      close();
      return;
    }
    halt();
    openFallback(null);
  }, [fallback, close, halt, openFallback]);

  const applyZip = useCallback(async (value: string) => {
    const zip = normalizeZip(value);
    if (!zip) {
      setError("Enter a 5-digit ZIP code.");
      requestFocus("zip");
      return;
    }
    halt();
    const next = ticket.current;
    setPendingZip(true);
    setError(null);
    const result = await findRacesByZip(zip, CYCLE).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null }));
    if (next !== ticket.current) return;
    setPendingZip(false);
    if (!result.ok) {
      setError(result.reason === "not_found" || result.reason === "bad_request" ? PLACE_COPY.zip : failCopy("unavailable"));
      requestFocus("zip");
      return;
    }
    const found = placeFromZip(zip, result.payload);
    if (!found) {
      setError(PLACE_COPY.zip);
      requestFocus("zip");
      return;
    }
    writeAskPlace(found);
    setPlace(found);
    setApproximate(false);
    setChosen(true);
    setFallback(false);
    setStatus("Location connected");
    requestFocus("status");
  }, [halt, requestFocus]);

  const applyState = useCallback((value: string) => {
    const found = placeFromState(value);
    if (!found) return;
    halt();
    writeAskPlace(found);
    setPlace(found);
    setApproximate(false);
    setChosen(true);
    setFallback(false);
    setError(null);
    setStatus("Location connected");
    requestFocus("status");
  }, [halt, requestFocus]);

  return { place, approximate, fallback, locating, pendingZip, error, status, chosen, zipRef, statusRef, locateRef, toggleRef, locate, disconnect, toggle, close, applyZip, applyState, openFallback };
}

export type PlaceController = ReturnType<typeof usePlace>;
export type { AskPlace, LocateFail };
