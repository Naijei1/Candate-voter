"use client";
import { useEffect, useRef } from "react";
import { Button, Icon, Input } from "@/components/ui";
import { withBasePath } from "@/lib/client-core";
import { useSearchBox, type Props } from "./useSearchBox";
import { SearchResults } from "./SearchResults";

export function SearchBox(props: Props) {
  const { id, mode, autoFocus } = props;
  const box = useSearchBox(props);
  const root = useRef<HTMLDivElement>(null);
  const { close, open } = box;
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, close]);
  const statusText =
    box.status === "loading"
      ? "Loading…"
      : box.status === "error"
        ? "Search is unavailable. Press Enter to search."
        : box.expanded
          ? box.idle
            ? box.options.length + " quick links"
            : box.options.length - 1 + " results"
          : "";
  return (
    <div
      ref={root}
      className={"sb sb-" + mode}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) box.close();
      }}
    >
      <form
        className="search-form"
        role="search"
        aria-label={mode === "header" ? "Search candidates, offices and stances" : "Search results"}
        action={withBasePath("/search")}
        method="get"
        onSubmit={(event) => {
          event.preventDefault();
          box.select();
        }}
        onPointerEnter={box.onPointerEnter}
      >
        <div className="sb-field">
          <Input
            leadingIcon="search"
            label="Search candidates, offices and stances"
            hideLabel
            id={id}
            name="q"
            value={box.query}
            enterKeyHint="search"
            autoComplete="off"
            autoFocus={autoFocus}
            data-autofocus={autoFocus}
            maxLength={120}
            placeholder="Candidate, office or stance"
            onFocus={box.onFocus}
            onKeyDown={box.onKeyDown}
            onChange={(e) => box.change(e.target.value)}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={box.expanded}
            aria-controls={id + "-lb"}
            aria-activedescendant={box.expanded && box.active >= 0 ? id + "-opt-" + box.active : undefined}
          />
          {box.query && (
            <button
              type="button"
              className="sb-clear"
              aria-label="Clear search"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                box.change("");
                document.getElementById(id)?.focus();
              }}
            >
              <Icon name="close" size="sm" />
            </button>
          )}
        </div>
        {mode === "page" && (
          <Button type="submit" variant="secondary" size="md">
            Search
          </Button>
        )}
      </form>
      <p role="status" className={"sb-status" + (box.expanded ? " sr" : "")}>
        {box.open && (box.query.trim() || box.idle) ? statusText : ""}
      </p>
      <SearchResults id={id} box={box} />
    </div>
  );
}
