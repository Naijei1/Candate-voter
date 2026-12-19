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
    <nav className="tabbar hidden [@media(max-width:760px)]:grid [@media(max-width:760px)]:grid-cols-[repeat(5,_1fr)] [@media(max-width:760px)]:fixed [@media(max-width:760px)]:left-0 [@media(max-width:760px)]:right-0 [@media(max-width:760px)]:bottom-0 [@media(max-width:760px)]:z-[45] [@media(max-width:760px)]:[background:rgb(20_23_26_/_96%)] [@media(max-width:760px)]:[border-top:1px_solid_rgb(var(--fg-rgb)_/_12%)] [@media(max-width:760px)]:pb-[env(safe-area-inset-bottom)] [@media(max-width:760px)]:[&_a]:flex [@media(max-width:760px)]:[&_a]:flex-col [@media(max-width:760px)]:[&_a]:items-center [@media(max-width:760px)]:[&_a]:justify-center [@media(max-width:760px)]:[&_a]:gap-[2px] [@media(max-width:760px)]:[&_a]:min-h-[64px] [@media(max-width:760px)]:[&_a]:text-[14px] [@media(max-width:760px)]:[&_a]:font-semibold [@media(max-width:760px)]:[&_a]:text-(--text-muted) [@media(max-width:760px)]:[&_a]:no-underline [@media(max-width:760px)]:[&_a[aria-current='page']]:text-(--text) [@media(max-width:760px)]:[&_a[aria-current='page']_.ic]:[fill:color-mix(in_srgb,_currentColor_18%,_transparent)] [@media(max-width:760px)]:[&_a[aria-current='page']_.ic]:text-(--accent-t) [&_a[aria-current='page']_.ic]:text-(--map-on) [@media(max-width:760px)]:[&_a[aria-current='location']]:text-(--text) [html[data-keyboard='open']_&]:hidden [@media(max-width:760px)]:[&_a]:leading-[1.15] [@media(max-width:760px)]:[&_a]:text-center [@media(max-width:760px)]:[&_a]:[padding:4px_2px] [@media(max-width:760px)]:[backdrop-filter:blur(12px)] [@media(max-width:760px)]:[&_a[aria-current='page']]:[box-shadow:inset_0_3px_0_var(--accent)] [@media(max-width:760px)]:[&_a[aria-current='location']]:[box-shadow:inset_0_3px_0_var(--accent)] [@media(max-width:760px)]:[&_a[aria-current]_.ic]:text-(--accent-t)" aria-label="Sections">
      {MOBILE_TABS.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={currentTab(path, tab)}>
          <Icon name={tab.icon} />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
