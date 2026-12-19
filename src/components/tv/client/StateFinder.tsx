"use client";
import { Input } from "@/components/ui";

import Link from "next/link";
import { useState } from "react";


export type StateRow = { code: string; name: string; href: string; covered: boolean; };

function matches(row: StateRow, query: string): boolean {
  if (!query) return true;
  const words = `${row.name} ${row.code}`.toLowerCase();
  return words.split(" ").some((word) => word.startsWith(query)) || words.includes(query);
}

export function StateFinder({ id, rows }: { id: string; rows: StateRow[]; }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = rows.filter((row) => matches(row, q));
  return (
    <div className="sfind flex flex-col gap-[8px]">
      <div>
        <Input
          leadingIcon="search"
          clearable
          label="Search states"
          id={`${id}-q`}
          type="search"
          placeholder="Type a state name…"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <ul className="slist max-h-[440px] overflow-y-auto [overscroll-behavior:contain] [border:1px_solid_var(--line)] [border-radius:var(--r)] [background:var(--surface)] [&_li_+_li]:[border-top:1px_solid_var(--line)] [&_a]:grid [&_a]:grid-cols-[40px_1fr_auto] [&_a]:gap-[12px] [&_a]:items-center [&_a]:min-h-[52px] [&_a]:[padding:0_16px] [&_a]:no-underline [&_a]:text-(--ink) [&_a:hover]:[background:var(--band)] [&_.code]:font-bold [&_.code]:text-[16px] [&_.code]:text-(--ink-2) [&_.st]:text-[16px] [&_.st]:text-(--ink-2) [&_.st.live]:text-(--map-on) [&_.st.live]:font-bold [&_a]:[margin-block:0]" id={id}>
        {rows.map((row) => (
          <li key={row.code} hidden={!shown.includes(row)}>
            <Link href={row.href}>
              <span className="code">{row.code}</span>
              <span className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2) [&_>_span:first-child]:font-semibold [&_>_span:first-child]:text-(--text-muted) [@media(min-width:761px)]:text-[14px] [@media(max-width:760px)]:text-[16px]">{row.name}</span>
              <span className={row.covered ? "st live" : "st"}>{row.covered ? "Full guide" : "Federal records"}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="noresult text-(--ink-2) [padding:12px_0]" hidden={shown.length > 0} aria-live="polite">
        No state matches that name.
      </p>
    </div>
  );
}
