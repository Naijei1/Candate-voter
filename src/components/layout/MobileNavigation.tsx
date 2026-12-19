"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { HOME_NAV, MOBILE_TAB_IDS, SECTIONS, sectionOf } from "@/lib/tv/nav";

export const MOBILE_TABS = [
  { id: "home", href: HOME_NAV.href, label: HOME_NAV.short, icon: HOME_NAV.icon },
  ...MOBILE_TAB_IDS.map((id) => {
    const item = SECTIONS.find((row) => row.id === id)!;
    return { id: item.id, href: item.href, label: item.short, icon: item.icon };
  }),
] as const satisfies ReadonlyArray<{ id: string; href: string; label: string; icon: IconName }>;

export function currentTab(path: string | null, tab: { id: string; href: string }) {
  if (path === tab.href) return "page";
  if (tab.id !== "home" && path && sectionOf(path) === tab.id) return "location";
  return undefined;
}

export function raisesKeyboard(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).matches !== "function") return false;
  const element = target as Element;
  if (element.matches("textarea, [contenteditable=''], [contenteditable='true']")) return true;
  if (!element.matches("input")) return false;
  const type = (element.getAttribute("type") ?? "text").toLowerCase();
  return !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"].includes(type);
}

export function keyboardOpen(input: { focusedField: boolean; layoutHeight: number; visualHeight: number | null }): boolean {
  if (input.focusedField) return true;
  if (input.visualHeight == null) return false;
  return input.layoutHeight - input.visualHeight > 150;
}

function useKeyboardFlag() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport ?? null;
    const update = () => {
      const open = keyboardOpen({
        focusedField: raisesKeyboard(document.activeElement),
        layoutHeight: window.innerHeight,
        visualHeight: viewport ? viewport.height : null,
      });
      if (open) root.dataset.keyboard = "open";
      else delete root.dataset.keyboard;
    };
    const later = () => window.setTimeout(update, 0);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    viewport?.addEventListener("resize", update);
    update();
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
      viewport?.removeEventListener("resize", update);
      delete root.dataset.keyboard;
    };
  }, []);
}

export function MobileNavigation() {
  const path = usePathname();
  useKeyboardFlag();
  return (
    <nav className="tabbar hidden" aria-label="Sections">
      {MOBILE_TABS.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={currentTab(path, tab)}>
          <Icon name={tab.icon} />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
