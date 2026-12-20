import { Fragment } from "react";
import { groupResults } from "@/lib/search/client";
import type { useSearchBox } from "./useSearchBox";

export function Marked({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return (
    <>
      {parts.map((part, index) =>
        index % 2 ? <mark key={index}>{part}</mark> : <Fragment key={index}>{part}</Fragment>,
      )}
    </>
  );
}
export function SearchResults({ id, box }: { id: string; box: ReturnType<typeof useSearchBox> }) {
  function option(index: number) {
    const row = box.options[index];
    return (
      <li
        key={index}
        id={id + "-opt-" + index}
        role="option"
        aria-selected={box.active === index}
        className="sb-opt"
        onPointerMove={() => box.setActive(index)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => box.select(row)}
      >
        <Marked text={row.t} query={box.query} />
        {row.s && (
          <small className="block muted">
            {row.g === "Committees" && "Committee · "}
            {row.s}
          </small>
        )}
      </li>
    );
  }
  return (
    <ul id={id + "-lb"} role="listbox" aria-label="Search results" hidden={!box.expanded} className="sb-list">
      {box.expanded &&
        groupResults(box.rows).map((group) => (
          <li role="presentation" key={group.label}>
            <div className="sr-group-label" id={id + group.label}>
              {group.label}
            </div>
            <ul role="group" aria-labelledby={id + group.label}>
              {group.rows.map((row) => option(box.options.indexOf(row)))}
            </ul>
          </li>
        ))}
      {box.expanded && option(box.options.length - 1)}
    </ul>
  );
}
