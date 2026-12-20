"use client";
import { useEffect, useRef, useState } from "react";
import { Icon, Sheet } from "@/components/ui";
import { isSearchShortcut } from "@/lib/search/shortcut";
import { loadIndex } from "@/lib/search/client";
import { SearchBox } from "./SearchBox";

export function HeaderSearch() {
  const [open, setOpen] = useState<"mobile" | "desktop" | null>(null);
  const [mac, setMac] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  function show() {
    if (document.querySelector("dialog[open]:not(:has(#hs-q))")) return;
    setOpen(matchMedia("(max-width:760px)").matches ? "mobile" : "desktop");
    document.getElementById("hs-q")?.focus();
  }
  function close() {
    setOpen(null);
    pill.current?.focus();
  }
  useEffect(() => {
    setMac(/Mac/.test(navigator.platform));
    function key(event: KeyboardEvent) {
      if (!event.defaultPrevented && !event.isComposing && !event.altKey && isSearchShortcut(event)) {
        event.preventDefault();
        show();
      }
    }
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    }
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  const warm = () => {
    void loadIndex().catch(() => undefined);
  };
  const box = <SearchBox mode="header" id="hs-q" autoFocus onNavigate={close} />;
  return (
    <div ref={root} className="hs">
      <button
        ref={pill}
        className="hs-pill"
        aria-label="Search"
        aria-expanded={!!open}
        onFocus={warm}
        onPointerEnter={warm}
        onClick={() => (open ? close() : show())}
      >
        <Icon name="search" />
        <span>Search candidates, races, states</span>
        <kbd>{mac ? "⌘K" : "/"}</kbd>
      </button>
      {open === "mobile" && (
        <Sheet open title="Search" onClose={close}>
          {box}
        </Sheet>
      )}
      {open === "desktop" && <div className="hs-pop">{box}</div>}
    </div>
  );
}
