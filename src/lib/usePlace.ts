"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { districtFromPoint, findRacesByZip } from "./actions";
import {
  canShareLocation, failCopy, locatePlace, placeFromState, placeFromZip, readAskPlace, writeAskPlace,
  type AskPlace, type LocateFail,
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
  const ticket = useRef(0);
  const zipRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const locateRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const saved = readAskPlace();
    if (saved) {
      setPlace(saved);
      setStatus("Location connected");
    }
  }, []);

  const openFallback = useCallback((message: string | null) => {
    setFallback(true);
    setError(message);
    setStatus("");
    queueMicrotask(() => zipRef.current?.focus());
  }, []);

  const locate = useCallback(async () => {
    const secure = typeof window !== "undefined" && window.isSecureContext;
    if (!canShareLocation(typeof navigator === "undefined" ? undefined : navigator, secure)) {
      openFallback(failCopy("unsupported"));
      return;
    }
    const next = ++ticket.current;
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
    writeAskPlace(result.place);
    setPlace(result.place);
    setApproximate(result.approximate);
    setFallback(false);
    setError(null);
    setStatus("Location connected");
    queueMicrotask(() => statusRef.current?.focus());
  }, [openFallback]);

  const disconnect = useCallback(() => {
    ticket.current += 1;
    writeAskPlace(null);
    setPlace(null);
    setApproximate(false);
    setFallback(false);
    setLocating(false);
    setPendingZip(false);
    setError(null);
    setStatus("");
    queueMicrotask(() => locateRef.current?.focus());
  }, []);

  const change = useCallback(() => {
    ticket.current += 1;
    setLocating(false);
    openFallback(null);
  }, [openFallback]);

  const applyZip = useCallback(async (value: string) => {
    const zip = normalizeZip(value);
    if (!zip) {
      setError("Enter a 5-digit ZIP code.");
      zipRef.current?.focus();
      return;
    }
    const next = ++ticket.current;
    setPendingZip(true);
    setError(null);
    const result = await findRacesByZip(zip, CYCLE).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null }));
    if (next !== ticket.current) return;
    setPendingZip(false);
    if (!result.ok) {
      setError(failCopy("unavailable"));
      zipRef.current?.focus();
      return;
    }
    const found = placeFromZip(zip, result.payload);
    if (!found) {
      setError("That ZIP did not match a district in the 50 states.");
      zipRef.current?.focus();
      return;
    }
    writeAskPlace(found);
    setPlace(found);
    setApproximate(false);
    setFallback(false);
    setStatus("Location connected");
    queueMicrotask(() => statusRef.current?.focus());
  }, []);

  const applyState = useCallback((value: string) => {
    const found = placeFromState(value);
    if (!found) return;
    ticket.current += 1;
    writeAskPlace(found);
    setPlace(found);
    setApproximate(false);
    setFallback(false);
    setError(null);
    setStatus("Location connected");
    queueMicrotask(() => statusRef.current?.focus());
  }, []);

  return { place, approximate, fallback, locating, pendingZip, error, status, zipRef, statusRef, locateRef, locate, disconnect, change, applyZip, applyState, openFallback };
}

export type PlaceController = ReturnType<typeof usePlace>;
export type { AskPlace, LocateFail };
