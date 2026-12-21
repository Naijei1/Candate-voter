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
  function option(index: number, extra = "") {
    const row = box.options[index];
    return (
      <li
        key={index}
        id={id + "-opt-" + index}
        role="option"
        aria-selected={box.active === index}
        className={"sb-opt" + extra}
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
      {box.expanded && box.idle && (
        <li role="presentation">
          <div className="sr-group-label" aria-hidden="true">
            Jump to
          </div>
          <ul role="group" aria-label="Jump to">
            {box.options.map((_, index) => option(index))}
          </ul>
        </li>
      )}
      {box.expanded && box.idle && (
        <li role="presentation" className="sb-hint" aria-hidden="true">
          <kbd>↑</kbd>
          <kbd>↓</kbd> move <kbd>Enter</kbd> open <kbd>Esc</kbd> close
        </li>
      )}
      {box.expanded &&
        !box.idle &&
        groupResults(box.rows).map((group) => (
          <li role="presentation" key={group.label}>
            <div className="sr-group-label" aria-hidden="true">
              {group.label}
              <span className="sr-count">{group.rows.length}</span>
            </div>
            <ul role="group" aria-label={group.label}>
              {group.rows.map((row) => option(box.options.indexOf(row)))}
            </ul>
          </li>
        ))}
      {box.expanded && !box.idle && option(box.options.length - 1, " sb-all")}
    </ul>
  );
}
