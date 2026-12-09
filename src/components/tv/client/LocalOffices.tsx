"use client";

import { useState, type ReactNode } from "react";
import type { LocalCategory, LocalOffice } from "@/lib/local/offices";

type Category = { id: LocalCategory; label: string };

/** Local offices as one ruled table with All / County / City / Judicial / School / Special Districts text tabs. Without JavaScript every row shows. Who is running is one page-level note, not a badge per row. */
export function LocalOffices({ offices, categories, last }: { offices: LocalOffice[]; categories: ReadonlyArray<Category>; last?: ReactNode }) {
  const [pick, setPick] = useState<LocalCategory | "all">("all");
  const used = categories.filter((category) => offices.some((office) => office.category === category.id));
  const label = (id: LocalCategory) => categories.find((category) => category.id === id)?.label ?? id;
  const shown = offices.filter((office) => pick === "all" || office.category === pick);
  return (
    <div className="lo">
      <div className="utabs lo-chips" role="group" aria-label="Show offices">
        <button className="chip" type="button" aria-pressed={pick === "all"} onClick={() => setPick("all")}>
          All races <span className="ct">{offices.length}</span>
        </button>
        {used.map((category) => (
          <button key={category.id} className="chip" type="button" aria-pressed={pick === category.id} onClick={() => setPick(category.id)}>
            {category.label} <span className="ct">{offices.filter((office) => office.category === category.id).length}</span>
          </button>
        ))}
      </div>
      <p className="sr" aria-live="polite">
        {shown.length} {shown.length === 1 ? "office" : "offices"} shown
      </p>
      <table className="rtab lo-t">
        <thead>
          <tr>
            <th scope="col">Office</th>
            <th scope="col">Type</th>
            <th scope="col">Notes</th>
          </tr>
        </thead>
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
      {last && pick === "all" ? <div className="lo-last">{last}</div> : null}
    </div>
  );
}
