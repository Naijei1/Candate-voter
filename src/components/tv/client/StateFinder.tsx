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
    <div className="sfind flex flex-col gap-3">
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
      <ul className="slist max-h-[440px] overflow-y-auto [overscroll-behavior:contain] [border:1px_solid_var(--line)] [border-radius:var(--r)] [background:var(--surface)]" id={id}>
        {rows.map((row) => (
          <li key={row.code} hidden={!shown.includes(row)}>
            <Link href={row.href}>
              <span className="code">{row.code}</span>
              <span className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2)">{row.name}</span>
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
