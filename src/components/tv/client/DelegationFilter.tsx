"use client";
import { useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui";
import { seatMatches } from "@/lib/delegation-filter";
export type SeatItem = { key: string; label: string; district: number; card: ReactNode };
export function DelegationFilter({ labelledBy, seats }: { labelledBy: string; seats: SeatItem[] }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const text = query.trim();
  const shown = new Set(seats.filter((seat) => seatMatches(seat.label, seat.district, text)).map((seat) => seat.key));
  const status = !text ? "" : shown.size
    ? `${shown.size} of ${seats.length} districts shown.`
    : `No representative or district matches “${text}”.`;
  return (
    <>
      <div className="ui-field dm-find">
        <label htmlFor={id}>Find by name or district</label>
        <div className="ui-input-wrap">
          <Icon name="search" size="sm" />
          <input id={id} className="ui-input" type="search" autoComplete="off" value={query}
            onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>
      <p className="dm-status" role="status">{status}</p>
      <ul className="dm-grid" role="list" aria-labelledby={labelledBy}>
        {seats.map((seat) => <li key={seat.key} hidden={!shown.has(seat.key)}>{seat.card}</li>)}
      </ul>
    </>
  );
}
