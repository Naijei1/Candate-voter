"use client";
import { useEffect, useRef, useState } from "react";
import { isSearchShortcut } from "@/lib/search/shortcut";

export function useSearchHotkeys(onOpen: () => void) {
  const [mac, setMac] = useState(false);
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    setMac(/Mac/.test(navigator.platform));
    function key(event: KeyboardEvent) {
      if (!event.defaultPrevented && !event.isComposing && !event.altKey && isSearchShortcut(event)) {
        event.preventDefault();
        open.current();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return mac;
}
