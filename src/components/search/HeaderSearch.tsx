"use client";
import { useEffect, useRef, useState } from "react";
import { Icon, Sheet } from "@/components/ui";
import { loadIndex } from "@/lib/search/client";
import type { Jump } from "@/lib/search/jumps";
import { SearchBox } from "./SearchBox";
import { useSearchHotkeys } from "./useSearchHotkeys";

export const SEARCH_EVENT = "tv:search";
export function openHeaderSearch() {
  window.dispatchEvent(new Event(SEARCH_EVENT));
}

export function HeaderSearch({ jumps }: { jumps?: Jump[] }) {
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLButtonElement>(null);
  const mac = useSearchHotkeys(() => show());
  function show() {
    if (document.querySelector("dialog[open]:not(:has(#hs-q))")) return;
    pill.current?.focus();
    setOpen(true);
  }
  function close() {
    setOpen(false);
    requestAnimationFrame(() => pill.current?.focus());
  }
  useEffect(() => {
    function fromDrawer() {
      requestAnimationFrame(() => requestAnimationFrame(() => show()));
    }
    window.addEventListener(SEARCH_EVENT, fromDrawer);
    return () => window.removeEventListener(SEARCH_EVENT, fromDrawer);
  }, []);
  const warm = () => {
    void loadIndex().catch(() => undefined);
  };
  return (
    <div className="hs">
      <button
        ref={pill}
        type="button"
        className="hs-pill"
        aria-label="Search candidates, offices, races"
        aria-expanded={open}
        aria-keyshortcuts="/ Control+K Meta+K"
        onFocus={warm}
        onPointerEnter={warm}
        onClick={() => (open ? close() : show())}
      >
        <Icon name="search" />
        <span className="hs-l">Search candidates, offices, races</span>
        <span className="hs-s">Search</span>
        <kbd>{mac ? "⌘K" : "/"}</kbd>
      </button>
      {open && (
        <Sheet open side="center" title="Search" className="hs-palette" onClose={close}>
          <SearchBox mode="header" id="hs-q" autoFocus jumps={jumps} onNavigate={close} />
        </Sheet>
      )}
    </div>
  );
}
