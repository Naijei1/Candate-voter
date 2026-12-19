"use client";
import { Chip, ChipGroup } from "@/components/ui";

import { useState, type ReactNode } from "react";
import type { LocalCategory, LocalOffice } from "@/lib/local/offices";

type Category = { id: LocalCategory; label: string; };

export function LocalOffices({ offices, categories, last }: { offices: LocalOffice[]; categories: ReadonlyArray<Category>; last?: ReactNode; }) {
  const [pick, setPick] = useState<LocalCategory | "all">("all");
  const used = categories.filter((category) => offices.some((office) => office.category === category.id));
  const label = (id: LocalCategory) => categories.find((category) => category.id === id)?.label ?? id;
  const shown = offices.filter((office) => pick === "all" || office.category === pick);
  return (
    <div className="lo">
      <ChipGroup label="Show offices">
        <Chip count={offices.length} active={pick === "all"} onClick={() => setPick("all")}>
          All races
        </Chip>
        {used.map((category) => (
          <Chip
            key={category.id}
            count={offices.filter((office) => office.category === category.id).length}
            active={pick === category.id}
            onClick={() => setPick(category.id)}
          >
            {category.label}
          </Chip>
        ))}
      </ChipGroup>
      <p className="sr" aria-live="polite">{shown.length} {shown.length === 1 ? "office" : "offices"} shown</p>
      <table className="rtab w-full [border-collapse:collapse] text-[16px] [&_th]:text-left [&_th]:[vertical-align:top] [&_th]:[padding:12px_16px_12px_0] [&_th]:[border-bottom:1px_solid_var(--border)] [&_td]:text-left [&_td]:[vertical-align:top] [&_td]:[padding:12px_16px_12px_0] [&_td]:[border-bottom:1px_solid_var(--border)] [&_thead_th]:[font:700_14px/1.3_var(--sans)] [&_thead_th]:text-(--text-muted) [&_thead_th]:[border-bottom-color:var(--border-strong)] [&_tbody_th]:font-semibold [&_tbody_th]:text-(--text) [&_td]:text-(--text-muted) [@media(max-width:600px)]:[&_thead]:absolute [@media(max-width:600px)]:[&_thead]:w-[1px] [@media(max-width:600px)]:[&_thead]:h-[1px] [@media(max-width:600px)]:[&_thead]:overflow-hidden [@media(max-width:600px)]:[&_thead]:[clip:rect(0_0_0_0)] [@media(max-width:600px)]:block [@media(max-width:600px)]:[&_tbody]:block [@media(max-width:600px)]:[&_tr]:block [@media(max-width:600px)]:[&_tr]:[padding:12px_0] [@media(max-width:600px)]:[&_tr]:[border-bottom:1px_solid_var(--border)] [@media(max-width:600px)]:[&_th]:block [@media(max-width:600px)]:[&_th]:[padding:2px_0] [@media(max-width:600px)]:[&_th]:[border:0] [@media(max-width:600px)]:[&_td]:block [@media(max-width:600px)]:[&_td]:[padding:2px_0] [@media(max-width:600px)]:[&_td]:[border:0] [@media(max-width:600px)]:[&_td:empty]:hidden mt-[16px] lo-t">
        <thead><tr><th scope="col">Office</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead>
        <tbody>
          {shown.map((office) => (
            <tr key={office.id}>
              <th scope="row">{office.name}</th>
              <td data-label="Type">{label(office.category)}</td>
              <td data-label="Notes">{office.note ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {last && pick === "all" ? <div className="lo-last [&_.lo-more]:inline-flex [&_.lo-more]:flex-wrap [&_.lo-more]:items-center [&_.lo-more]:[gap:4px_10px] [&_.lo-more]:min-h-[44px] [&_a]:[margin-block:0] [&_.lo-more]:[flex-direction:row] [&_.lo-more]:justify-start [&_.lo-more]:text-left [&_.lo-more]:h-auto [&_.lo-more]:[padding:8px_0] [&_.lo-more]:[border:0] [&_.lo-more]:rounded-none [&_.lo-more]:[background:none] [&_.lo-more_b]:underline [&_.lo-more_b]:[text-underline-offset:3px] [&_.lo-more_b]:text-(--link) p-[0] [border-style:dashed] [border-color:var(--border-strong)] [background:transparent] [box-shadow:none] mt-[16px]">{last}</div> : null}
    </div>
  );
}
