"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SECTIONS, sectionOf, type SectionId } from "@/lib/tv/nav";

export { sectionOf };

/** On Home, the tab for the section in view gets the red underline. Purely visual; tabs still open full pages. */
function useSectionInView(active: boolean): SectionId | null {
  const [inView, setInView] = useState<SectionId | null>(null);
  useEffect(() => {
    if (!active || !("IntersectionObserver" in window)) {
      setInView(null);
      return;
    }
    const nodes = SECTIONS.map((item) => document.getElementById(item.id)).filter((node): node is HTMLElement => Boolean(node));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setInView(entry.target.id as SectionId);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    nodes.forEach((node) => observer.observe(node));
    const atTop = () => {
      if (window.scrollY < 200) setInView(null);
    };
    window.addEventListener("scroll", atTop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", atTop);
    };
  }, [active]);
  return inView;
}

/** Desktop tabs, one per section in homepage order. The current section has a red underline. */
export function PrimaryNav() {
  const pathname = usePathname() ?? "/";
  const current = sectionOf(pathname);
  const inView = useSectionInView(pathname === "/");
  return (
    <nav className="nav" aria-label="Primary">
      {SECTIONS.map((item) => (
        <Link key={item.id} href={item.href} aria-current={current === item.id ? "page" : undefined} data-inview={inView === item.id ? "" : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
