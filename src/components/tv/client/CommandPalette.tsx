"use client";
import { Button, Input } from "@/components/ui";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { looksLikeQuestion, searchIndex, type IndexEntry } from "@/lib/tv/index-search";
import { Icon } from "@/components/ui/Icon";

type Row = IndexEntry | { g: "Ask"; t: string; s: string; h: string; i: "ask" };

export function SearchButton() {
  return (
    <Button variant="icon" className="srch-b inline-flex items-center gap-[6px] min-h-[44px] p-0 rounded-[999px] [border:0] [background:none] text-(--text) [font:600_16px/1.2_var(--sans)] cursor-pointer whitespace-nowrap [&:hover]:[background:var(--band)] [@media(max-width:1000px)]:p-0 [@media(max-width:1000px)]:w-[44px] [@media(max-width:1000px)]:justify-center [@media(max-width:1000px)]:[&_span]:absolute [@media(max-width:1000px)]:[&_span]:w-[1px] [@media(max-width:1000px)]:[&_span]:h-[1px] [@media(max-width:1000px)]:[&_span]:overflow-hidden [@media(max-width:1000px)]:[&_span]:[clip:rect(0_0_0_0)] [@media(max-width:1000px)]:[&_span]:whitespace-nowrap w-[44px] h-[44px] justify-center [&:hover]:p-0 [&:hover]:w-[44px] [&:hover]:h-[44px] [&:hover]:justify-center [&:hover]:rounded-[999px] [&:hover]:text-(--text)" type="button" aria-label="Search" onClick={() => window.dispatchEvent(new Event("tv:search"))}>
      <Icon name="search" />
    </Button>
  );
}

export function CommandPalette({ index }: { index: IndexEntry[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const router = useRouter();

  const rows = useMemo<Row[]>(() => {
    const raw = query.trim();
    const shown: Row[] = raw
      ? searchIndex(index, raw)
      : [...index.filter((entry) => entry.g === "Pages").slice(0, 6), ...index.filter((entry) => entry.g === "Races")];
    if (raw) {
      const ask: Row = { g: "Ask", t: `Ask: “${raw}”`, s: "Answer with sources", h: `/ask?q=${encodeURIComponent(raw)}`, i: "ask" };
      if (looksLikeQuestion(raw)) shown.unshift(ask);
      else shown.push(ask);
    }
    return shown;
  }, [index, query]);

  useEffect(() => {
    const open = () => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (dialog.open) {
        dialog.close();
        return;
      }
      setQuery("");
      setSelected(0);
      dialog.showModal();
      inputRef.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement as HTMLElement | null)?.tagName ?? "");
      if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener("tv:search", open);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("tv:search", open);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const go = (href: string) => {
    dialogRef.current?.close();
    router.push(href);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelected((value) => (rows.length ? (value + 1) % rows.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelected((value) => (rows.length ? (value - 1 + rows.length) % rows.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[selected];
      if (row) go(row.h);
      else if (query.trim()) go(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  let group = "";
  return (
    <dialog
      className="cmdk fixed top-[10vh] left-[50%] [transform:translateX(-50%)] m-0 [width:min(640px,_calc(100vw_-_24px))] [background:var(--surface)] rounded-[12px] [box-shadow:var(--shadow-pop)] overflow-hidden"
      ref={dialogRef}
      aria-label="Search"
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
    >
      <div className="ck-in [&_input]:[flex:1] [&_input]:min-h-[52px] [&_input]:[border:0] [&_input]:[background:none] [&_input]:text-(--ink) [&_input]:[font:400_18px_var(--sans)] [&_input]:[outline:none] flex items-center gap-[12px] [padding:8px_8px_8px_20px] [border-bottom:1px_solid_var(--line)]">
        <Input leadingIcon="search" clearable hideLabel label="Search"
          ref={inputRef}
          type="search"
          placeholder="Name, district, state or a question…"
          aria-label="Search"
          aria-controls="ck-list"
          aria-activedescendant={rows[selected] ? `ck-${selected}` : undefined}
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
        />
        <Button variant="icon" type="button" aria-label="Close search" onClick={() => dialogRef.current?.close()}>
          <Icon name="close" />
        </Button>
      </div>
      <div className="ck-list max-h-[60vh] overflow-y-auto [overscroll-behavior:contain] p-[8px]" id="ck-list" role="listbox" aria-label="Results">
        {rows.map((row, n) => {
          const heading = row.g !== group ? row.g : null;
          group = row.g;
          return (
            <div key={`${row.h}-${n}`} role="presentation">
              {heading ? (
                <div className="text-[14px] font-bold text-(--ink-2) [padding:12px_12px_4px]" role="presentation">{heading}</div>
              ) : null}
              <a
                className="ck-i [&_>_:first-child]:[grid-row:1_/_3] [&_.sub]:text-[16px] [&_.sub]:text-(--ink-2) [&[aria-selected='true']]:[background:var(--band)] [&:hover]:[background:var(--band)] rounded-[12px] grid [grid-template-columns:40px_1fr] [grid-template-rows:auto_auto] gap-x-[12px] items-center [padding:8px_12px] rounded-[12px] no-underline text-(--ink) min-h-[52px]"
                role="option"
                id={`ck-${n}`}
                href={row.h}
                aria-selected={n === selected}
                onClick={(event) => {
                  event.preventDefault();
                  go(row.h);
                }}
              >
                {"img" in row && row.img !== undefined ? (
                  <span className="face">{row.img ? <img src={row.img} alt="" width={32} height={32} /> : null}</span>
                ) : (
                  <span className="ai w-[40px] h-[40px] rounded-[12px] grid [place-items:center] [background:var(--band)] text-(--text)"><Icon name={("i" in row && row.i) || "info"} size="sm" /></span>
                )}
                <span>{row.t}</span>
                <span className="sub">{row.s}</span>
              </a>
            </div>
          );
        })}
      </div>
    </dialog>
  );
}
