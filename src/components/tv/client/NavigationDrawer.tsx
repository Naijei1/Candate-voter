"use client";
import { Sheet, SheetTrigger, DropdownMenu, Button, Input } from "@/components/ui";
import { DocumentLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useMemo, useRef } from "react";
import { PRIMARY, MORE, menuLabel, SECTIONS, sectionOf, type SectionId } from "@/lib/tv/nav";
import { looksLikeQuestion, searchIndex, type IndexEntry } from "@/lib/tv/index-search";
import { Icon } from "@/components/ui/Icon";

export function NavigationDrawer({ children }: { children: React.ReactNode; }) { return <SheetTrigger label="Menu" icon="menu" className="only-m hidden">{({ open, setOpen }) => <Sheet title="Menu" open={open} onClose={() => setOpen(false)}>{children}</Sheet>}</SheetTrigger>; }

export { sectionOf };

function useSectionInView(active: boolean): SectionId | null {
  const [inView, setInView] = useState<SectionId | null>(null);
  useEffect(() => {
    if (!active || !("IntersectionObserver" in window)) { setInView(null); return; }
    const nodes = SECTIONS.map((item) => document.getElementById(item.id)).filter((node): node is HTMLElement => Boolean(node));
    const observer = new IntersectionObserver( (entries) => { for (const entry of entries) { if (entry.isIntersecting) setInView(entry.target.id as SectionId); } }, { rootMargin: "-45% 0px -50% 0px" }, );
    nodes.forEach((node) => observer.observe(node));
    const atTop = () => { if (window.scrollY < 200) setInView(null); };
    window.addEventListener("scroll", atTop, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", atTop); };
  }, [active]);
  return inView;
}

export function PrimaryNav() {
  const pathname = usePathname() ?? "/";
  const current = sectionOf(pathname);
  const inView = useSectionInView(pathname === "/");
  return (<nav className="nav flex min-w-0 flex-auto items-stretch self-stretch" aria-label="Primary">
      {PRIMARY.map((item) => (<Link className="relative inline-flex min-h-(--hdr-h) items-center gap-1 px-[11px] whitespace-nowrap [font:600_14px/1.2_var(--sans)] text-(--text-muted) no-underline hover:bg-[rgb(var(--fg-rgb)_/_5%)] hover:text-(--text) aria-[current=page]:text-(--text) data-inview:text-(--text) focus-visible:outline-offset-[-3px]" key={item.id} href={item.href} aria-current={current === item.id ? "page" : undefined} data-inview={inView === item.id ? "" : undefined}>
          {item.label}</Link>))}
      <DropdownMenu label="More" trigger={<>More <span aria-hidden="true">▾</span></>} triggerClassName="nav-b whitespace-nowrap" current={MORE.some(({id})=>id===(current??inView))} items={MORE.map(item=>({kind:"link",label:menuLabel(item),href:item.href,current:item.id===current}))}/></nav>);
}

type Row = IndexEntry | { g: "Ask"; t: string; s: string; h: string; i: "ask" };

export function SearchButton() { return (<Button variant="icon" className="srch-b" type="button" aria-label="Search" onClick={() => window.dispatchEvent(new Event("tv:search"))}><Icon name="search" /></Button>); }

export function CommandPalette({ index }: { index: IndexEntry[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const router = useRouter();

  const rows = useMemo<Row[]>(() => {
    const raw = query.trim();
    const shown: Row[] = raw ? searchIndex(index, raw) : [...index.filter((entry) => entry.g === "Pages").slice(0, 6), ...index.filter((entry) => entry.g === "Races")];
    if (raw) { const ask: Row = { g: "Ask", t: `Ask: “${raw}”`, s: "Answer with sources", h: `/ask?q=${encodeURIComponent(raw)}`, i: "ask" }; if (looksLikeQuestion(raw)) shown.unshift(ask); else shown.push(ask); }
    return shown;
  }, [index, query]);

  useEffect(() => {
    const open = () => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (dialog.open) { dialog.close(); return; }
      setQuery("");
      setSelected(0);
      dialog.showModal();
      inputRef.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => { const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement as HTMLElement | null)?.tagName ?? ""); if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) { event.preventDefault(); open(); } };
    window.addEventListener("tv:search", open);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("tv:search", open); window.removeEventListener("keydown", onKey); };
  }, []);

  const go = (href: string) => { dialogRef.current?.close(); router.push(href); };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setSelected((value) => (rows.length ? (value + 1) % rows.length : 0)); } else if (event.key === "ArrowUp") { event.preventDefault(); setSelected((value) => (rows.length ? (value - 1 + rows.length) % rows.length : 0)); } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[selected];
      if (row) go(row.h); else if (query.trim()) go(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  let group = "";
  return (<dialog className="cmdk fixed top-[10vh] left-[50%] [transform:translateX(-50%)] m-0 [width:min(640px,_calc(100vw_-_24px))] [background:var(--surface)] rounded-card [box-shadow:var(--shadow-pop)] overflow-hidden" ref={dialogRef} aria-label="Search" onClick={(event) => { if (event.target === dialogRef.current) dialogRef.current?.close(); }}>
      <div className="ck-in flex items-center gap-3 [padding:8px_8px_8px_20px] [border-bottom:1px_solid_var(--line)]">
        <Input leadingIcon="search" clearable hideLabel label="Search" ref={inputRef} type="search" placeholder="Name, district, state or a question…" aria-label="Search" aria-controls="ck-list" aria-activedescendant={rows[selected] ? `ck-${selected}` : undefined} autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); setSelected(0); }} onKeyDown={onKeyDown}/>
        <Button variant="icon" type="button" aria-label="Close search" onClick={() => dialogRef.current?.close()}><Icon name="close" /></Button>
      </div>
      <div className="ck-list max-h-[60vh] overflow-y-auto [overscroll-behavior:contain] p-[8px]" id="ck-list" role="listbox" aria-label="Results">
        {rows.map((row, n) => {
          const heading = row.g !== group ? row.g : null;
          group = row.g;
          return (<div key={`${row.h}-${n}`} role="presentation">
              {heading ? (<div className="text-[14px] font-bold text-(--ink-2) [padding:12px_12px_4px]" role="presentation">{heading}</div>) : null}
              <DocumentLink className="ck-i [&_.sub]:[font-size:16px] [&_.sub]:[color:var(--ink-2)] grid [grid-template-columns:40px_1fr] [grid-template-rows:auto_auto] gap-x-[12px] items-center [padding:8px_12px] rounded-ui no-underline text-(--ink) min-h-[52px]" role="option" id={`ck-${n}`} href={row.h} aria-selected={n === selected} onClick={(event) => { event.preventDefault(); go(row.h); }}>
                {"img" in row && row.img !== undefined ? (<span className="face">{row.img ? <img src={row.img} alt="" width={32} height={32} /> : null}</span>) : (<span className="ai w-[40px] h-[40px] rounded-card grid [place-items:center] [background:var(--band)] text-(--text)"><Icon name={("i" in row && row.i) || "info"} size="sm" /></span>)}
                <span>{row.t}</span>
                <span className="sub">{row.s}</span></DocumentLink></div>);
        })}</div></dialog>);
}
