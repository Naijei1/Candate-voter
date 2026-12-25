"use client";
import { useEffect, useRef } from "react";
import { useSearchParams, usePathname } from "next/navigation";
export function NavigationProgress() {
  const bar = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    let timer: number;
    function finish() {
      window.clearTimeout(timer);
      if (!element || element.dataset.state === "idle") return;
      element.dataset.state = "done";
      timer = window.setTimeout(() => { element.dataset.state = "idle"; }, 450);
    }
    function start(event: MouseEvent) {
      if (!element || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      if (link.origin !== location.origin || link.pathname + link.search === location.pathname + location.search) return;
      window.clearTimeout(timer);
      element.dataset.state = "loading";
      timer = window.setTimeout(finish, 10000);
    }
    finish();
    document.addEventListener("click", start, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", start, true);
    };
  }, [pathname, search]);

  return <div ref={bar} className="route-progress" data-state="idle" aria-hidden="true" />;
}
