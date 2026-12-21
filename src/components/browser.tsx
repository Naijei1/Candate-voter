"use client";
import { Button, DropdownMenu, Icon, NavigationLink as Link, Sheet, SheetTrigger, Chevron } from "@/components/ui"; import { type SectionId, HOME_NAV, MOBILE_TAB_IDS, SECTIONS, sectionOf, PRIMARY, MORE, menuLabel } from "@/lib/client";
import { usePathname } from "next/navigation"; import Script from "next/script";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AccountMenu, useSession } from "@/components/auth"; import { YoursLink } from "@/components/tv/client/Follow"; import { openHeaderSearch } from "./search/HeaderSearch";
const MOBILE_TABS = [{ ...HOME_NAV, id: "home" }, ...MOBILE_TAB_IDS.map(id => SECTIONS.find(item => item.id === id)!)];
import { useKeyboardFlag, usePageviews, useVisits } from "@/lib/hooks";
const MY_RACES = { label: "My races" };
export function MobileNavigation() { const path = usePathname(); useKeyboardFlag();
  return (<nav className="tabbar hidden" aria-label="Sections">{MOBILE_TABS.map((tab) => (<Link data-block key={tab.id} href={tab.href} aria-current={path === tab.href ? "page" : path && sectionOf(path) === tab.id ? "location" : undefined}><Icon name={tab.icon} /><span>{tab.short}</span></Link>))}</nav>); }


export function ServiceWorker() { return useVisits(); }
export function GoatCounter() {
  const { enabled, setReady } = usePageviews();
  if (!enabled) return null;
  return (<Script src="https://gc.zgo.at/count.js" strategy="afterInteractive" data-goatcounter="https://naijei-voter.goatcounter.com/count" referrerPolicy="no-referrer" onReady={() => setReady(true)} />); }

export function ScrollFlag() { const ref = useRef<HTMLSpanElement>(null); useEffect(() => {
    const mast = ref.current?.closest(".mast"); if (!mast) return; let frame = 0;
    const update = () => { frame = 0; mast.toggleAttribute("data-scrolled", window.scrollY > 8); };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update(); window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); }; }, []);
  return <span ref={ref} hidden />; }

const DrawerClose = createContext<(() => void) | null>(null);
export function NavigationDrawer({ children }: { children: ReactNode; }) { return <SheetTrigger label="Menu" icon="menu" className="only-m hidden">{({ open, setOpen }) => <Sheet title="Menu" open={open} onClose={() => setOpen(false)}><DrawerClose.Provider value={() => setOpen(false)}>{children}</DrawerClose.Provider></Sheet>}</SheetTrigger>; }

export function AlertsButton() { const { signedIn } = useSession();
  return (<DropdownMenu label="Alerts" align="end" width={340} triggerVariant="icon" triggerClassName="bell" trigger={<Icon name="bell"/>} panel={<div className="al">
      <div className="al-h"><Icon name="bell" size="sm" /><h2>Alerts</h2></div>
      <p className="al-lead">Follow a race or candidate. We email you when something new is posted:</p>
      <ul className="al-list"><li>New Federal Election Commission reports</li><li>New candidate filings</li><li>Certified results</li></ul>
      <p className="al-soon">Alerts on bills and new laws are coming next.</p>
      <p><Button2 signedIn={signedIn} /></p></div>}/>); }
function Button2({ signedIn }: { signedIn: boolean }) { return <Button variant="primary" size="sm" href={signedIn ? "/account" : "/sign-in"} fullWidth>{signedIn ? "My watchlist" : "Sign in to follow"}</Button>; }

function useSectionInView(active: boolean): SectionId | null { const [inView, setInView] = useState<SectionId | null>(null); useEffect(() => {
    if (!active || !("IntersectionObserver" in window)) { setInView(null); return; } const nodes = SECTIONS.map((item) => document.getElementById(item.id)).filter((node): node is HTMLElement => Boolean(node));
    const observer = new IntersectionObserver( (entries) => { for (const entry of entries) { if (entry.isIntersecting) setInView(entry.target.id as SectionId); } }, { rootMargin: "-45% 0px -50% 0px" }, );
    nodes.forEach((node) => observer.observe(node)); const atTop = () => { if (window.scrollY < 200) setInView(null); }; window.addEventListener("scroll", atTop, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", atTop); }; }, [active]); return inView; }
export function PrimaryNav() { const pathname = usePathname() ?? "/"; const current = sectionOf(pathname); const inView = useSectionInView(pathname === "/");
  return (<nav className="nav flex min-w-0 flex-auto items-stretch self-stretch" aria-label="Primary">
      {PRIMARY.map((item) => (<Link data-block className="nav-link" key={item.id} href={item.href} aria-current={current === item.id ? "page" : undefined} data-inview={inView === item.id ? "" : undefined}>
          {item.label}</Link>))}
      <DropdownMenu label="More" trigger={<>More<Chevron /></>} triggerClassName="nav-b whitespace-nowrap" current={MORE.some(({id})=>id===(current??inView))} items={MORE.map(item=>({kind:"link",label:menuLabel(item),href:item.href,current:item.id===current}))}/></nav>); }

export function DrawerNav({ stateHref, stateName, whereToVote }: { stateHref: string; stateName: string; whereToVote: ReactNode }) {
  const path = usePathname() ?? "/"; const closeDrawer = useContext(DrawerClose); const current = sectionOf(path);
  const cur = (href: string, id?: string) => (path === href || (id && current === id && path !== "/") ? "page" : undefined);
  return (
    <nav className="drawer" aria-label="All sections">
      <button type="button" className="dr-search" onClick={() => { closeDrawer?.(); openHeaderSearch(); }}><Icon name="search" size="sm" /><span>Search candidates, races, states</span></button>
      <h3 id="dr-sec">Sections</h3>
      <ul aria-labelledby="dr-sec">{[HOME_NAV, ...PRIMARY].map((item) => <li key={item.href}><Link data-block className="dr-link" href={item.href} aria-current={path === item.href ? "page" : undefined}><Icon name={item.icon} size="sm" />{item.label}</Link></li>)}</ul>
      <h3 id="dr-yours">Your races</h3>
      <ul aria-labelledby="dr-yours"><li><YoursLink className="dr-link">{MY_RACES.label}</YoursLink></li><li>{whereToVote}</li><li><Link data-block className="dr-link" href={stateHref} aria-current={cur(stateHref, "map")}>All {stateName} races</Link></li></ul>
      <h3 id="dr-more">More</h3>
      <ul aria-labelledby="dr-more">{MORE.map((item) => <li key={item.id}><Link data-block className="dr-link" href={item.href} aria-current={cur(item.href, item.id)}>{menuLabel(item)}</Link></li>)}<li><Link data-block className="dr-link" href="/officeholders" aria-current={cur("/officeholders")}>Who holds office now</Link></li><li><Link data-block className="dr-link" href="/sources" aria-current={cur("/sources")}>Where our facts come from</Link></li></ul>
      <div className="dr-account"><AccountMenu drawer /></div>
    </nav>
  );
}
