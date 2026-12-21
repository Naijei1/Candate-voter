"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon, Sheet } from "@/components/ui";
import { isSearchShortcut } from "@/lib/search/shortcut";
import { loadIndex } from "@/lib/search/client";
import type { Jump } from "@/lib/search/jumps";
import { SearchBox } from "./SearchBox";

export const SEARCH_EVENT = "tv:search";
export function openHeaderSearch() {
  window.dispatchEvent(new Event(SEARCH_EVENT));
}

export function HeaderSearch({ jumps }: { jumps?: Jump[] }) {
  const [open, setOpen] = useState<"mobile" | "desktop" | null>(null);
  const [mac, setMac] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const showRef = useRef<() => void>(() => undefined);
  const closeRef = useRef<() => void>(() => undefined);
  const restore = useRef(false);
  function show() {
    if (document.querySelector("dialog[open]:not(:has(#hs-q))")) return;
    setOpen(matchMedia("(max-width:760px)").matches ? "mobile" : "desktop");
    document.getElementById("hs-q")?.focus();
  }
  showRef.current = show;
  function close() {
    restore.current = true;
    setOpen(null);
  }
  useLayoutEffect(() => {
    if (open === null && restore.current) {
      restore.current = false;
      pill.current?.focus();
    }
  }, [open]);
  closeRef.current = close;
  useEffect(() => {
    setMac(/Mac/.test(navigator.platform));
    function key(event: KeyboardEvent) {
      if (!event.defaultPrevented && !event.isComposing && !event.altKey && isSearchShortcut(event)) {
        event.preventDefault();
        showRef.current();
      }
    }
    function sheetEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const sheet = document.getElementById("hs-q")?.closest("dialog");
      if (sheet?.open) {
        event.preventDefault();
        closeRef.current();
      }
    }
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen((current) => (current === "desktop" ? null : current));
    }
    function fromDrawer() {
      requestAnimationFrame(() => requestAnimationFrame(() => showRef.current()));
    }
    document.addEventListener("keydown", key);
    document.addEventListener("keydown", sheetEscape);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener(SEARCH_EVENT, fromDrawer);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("keydown", sheetEscape);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener(SEARCH_EVENT, fromDrawer);
    };
  }, []);
  const warm = () => {
    void loadIndex().catch(() => undefined);
  };
  const box = <SearchBox mode="header" id="hs-q" autoFocus jumps={jumps} onNavigate={close} />;
  return (
    <div ref={root} className="hs" data-open={open ?? undefined}>
      <button
        ref={pill}
        type="button"
        className="hs-pill"
        aria-label="Search"
        aria-expanded={!!open}
        aria-keyshortcuts="/ Control+K Meta+K"
        onFocus={warm}
        onPointerEnter={warm}
        onClick={() => (open ? close() : show())}
      >
        <Icon name="search" />
        <span className="hs-l">Search candidates, races, states</span>
        <span className="hs-s">Search</span>
        <kbd>{mac ? "⌘K" : "/"}</kbd>
      </button>
      {open === "mobile" && (
        <Sheet open side="top" title="Search" onClose={close}>
          {box}
        </Sheet>
      )}
      {open === "desktop" && <div className="hs-pop hs-field">{box}</div>}
    </div>
  );
}
