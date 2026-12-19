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
      <table className="rtab w-full [border-collapse:collapse] text-[16px] mt-[16px] lo-t">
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
      {last && pick === "all" ? <div className="lo-last p-[0] [border-style:dashed] [border-color:var(--border-strong)] [background:transparent] [box-shadow:none] mt-[16px]">{last}</div> : null}
    </div>
  );
}
