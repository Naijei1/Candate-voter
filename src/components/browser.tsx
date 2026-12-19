"use client";
import { Button, DropdownMenu, Icon, NavigationLink as Link, Sheet, SheetTrigger } from "@/components/ui"; import type { SectionId } from "@/lib/client"; import { HOME_NAV, MOBILE_TAB_IDS, SECTIONS, sectionOf, PRIMARY, MORE, menuLabel } from "@/lib/client";
import { usePathname } from "next/navigation"; import Script from "next/script";
import { useEffect, useState } from "react";
const MOBILE_TABS = [{ ...HOME_NAV, id: "home" }, ...MOBILE_TAB_IDS.map(id => SECTIONS.find(item => item.id === id)!)];
import { useKeyboardFlag } from "@/lib/hooks";
export function MobileNavigation() { const path = usePathname(); useKeyboardFlag();
  return (<nav className="tabbar hidden" aria-label="Sections">{MOBILE_TABS.map((tab) => (<Link key={tab.id} href={tab.href} aria-current={path === tab.href ? "page" : path && sectionOf(path) === tab.id ? "location" : undefined}><Icon name={tab.icon} /><span>{tab.short}</span></Link>))}</nav>); }

import { usePageviews, useVisits } from "@/lib/hooks";
export function ServiceWorker() { return useVisits(); }
export function GoatCounter() {
  const { enabled, setReady } = usePageviews();
  if (!enabled) return null;
  return (<Script src="https://gc.zgo.at/count.js" strategy="afterInteractive" data-goatcounter="https://naijei-voter.goatcounter.com/count" referrerPolicy="no-referrer" onReady={() => setReady(true)} />); }
export function NavigationDrawer({ children }: { children: React.ReactNode; }) { return <SheetTrigger label="Menu" icon="menu" className="only-m hidden">{({ open, setOpen }) => <Sheet title="Menu" open={open} onClose={() => setOpen(false)}>{children}</Sheet>}</SheetTrigger>; }

function useSectionInView(active: boolean): SectionId | null { const [inView, setInView] = useState<SectionId | null>(null); useEffect(() => {
    if (!active || !("IntersectionObserver" in window)) { setInView(null); return; } const nodes = SECTIONS.map((item) => document.getElementById(item.id)).filter((node): node is HTMLElement => Boolean(node));
    const observer = new IntersectionObserver( (entries) => { for (const entry of entries) { if (entry.isIntersecting) setInView(entry.target.id as SectionId); } }, { rootMargin: "-45% 0px -50% 0px" }, );
    nodes.forEach((node) => observer.observe(node)); const atTop = () => { if (window.scrollY < 200) setInView(null); }; window.addEventListener("scroll", atTop, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", atTop); }; }, [active]); return inView; }
export function PrimaryNav() { const pathname = usePathname() ?? "/"; const current = sectionOf(pathname); const inView = useSectionInView(pathname === "/");
  return (<nav className="nav flex min-w-0 flex-auto items-stretch self-stretch" aria-label="Primary">
      {PRIMARY.map((item) => (<Link className="nav-link" key={item.id} href={item.href} aria-current={current === item.id ? "page" : undefined} data-inview={inView === item.id ? "" : undefined}>
          {item.label}</Link>))}
      <DropdownMenu label="More" trigger={<>More <span aria-hidden="true">▾</span></>} triggerClassName="nav-b whitespace-nowrap" current={MORE.some(({id})=>id===(current??inView))} items={MORE.map(item=>({kind:"link",label:menuLabel(item),href:item.href,current:item.id===current}))}/></nav>); }
export function SearchButton() {
  return <Button variant="icon" aria-label="Search" href="/search" leadingIcon="search" />; }
