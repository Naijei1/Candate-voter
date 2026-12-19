"use client";
import { useEffect } from "react";
export function raisesKeyboard(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).matches !== "function") return false;
  const element = target as Element;
  if (element.matches("textarea, [contenteditable=''], [contenteditable='true']")) return true;
  if (!element.matches("input")) return false;
  const type = (element.getAttribute("type") ?? "text").toLowerCase();
  return !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"].includes(type); }

export function keyboardOpen(input: { focusedField: boolean; layoutHeight: number; visualHeight: number | null }): boolean {
  return input.focusedField || (input.visualHeight != null && input.layoutHeight - input.visualHeight > 150); }

export function useKeyboardFlag() {
  useEffect(() => {
    const root = document.documentElement; const viewport = window.visualViewport ?? null;
    const update = () => { const open = keyboardOpen({ focusedField: raisesKeyboard(document.activeElement), layoutHeight: window.innerHeight, visualHeight: viewport ? viewport.height : null, }); if (open) root.dataset.keyboard = "open"; else delete root.dataset.keyboard; };
    const later = () => window.setTimeout(update, 0); document.addEventListener("focusin", update); document.addEventListener("focusout", later); viewport?.addEventListener("resize", update); update();
    return () => { document.removeEventListener("focusin", update); document.removeEventListener("focusout", later); viewport?.removeEventListener("resize", update); delete root.dataset.keyboard; }; }, []); }

