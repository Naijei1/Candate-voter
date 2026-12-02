"use client";

import { useState, type ReactNode } from "react";
import type { LocalCategory, LocalOffice } from "@/lib/local/offices";

type Category = { id: LocalCategory; label: string };

/** Local office cards with All / County / City / Judicial / School / Special Districts chips. Without JavaScript every card shows. */
export function LocalOffices({ offices, categories, last }: { offices: LocalOffice[]; categories: ReadonlyArray<Category>; last?: ReactNode }) {
  const [pick, setPick] = useState<LocalCategory | "all">("all");
  const used = categories.filter((category) => offices.some((office) => office.category === category.id));
  const label = (id: LocalCategory) => categories.find((category) => category.id === id)?.label ?? id;
  const shown = offices.filter((office) => pick === "all" || office.category === pick);
  return (
    <div className="lo">
      <div className="chips lo-chips" role="group" aria-label="Show offices">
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
      <ul className="lo-g" role="list">
        {shown.map((office) => (
          <li key={office.id} className="lo-c">
            <div className="lo-h">
              <h3>{office.name}</h3>
              <span className="lo-tag">Local</span>
            </div>
            <p className="lo-k">
              {label(office.category)}
              {office.note ? ` · ${office.note}` : ""}
            </p>
            <p className="lo-run">
              <span className="soon">Coming next</span> Who is running
            </p>
          </li>
        ))}
        {last && pick === "all" ? <li className="lo-c lo-last">{last}</li> : null}
      </ul>
    </div>
  );
}
