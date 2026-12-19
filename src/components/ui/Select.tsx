"use client";

import React, { useId, useRef, useLayoutEffect, useReducer, useEffect, useState } from "react";
import { Icon } from "./Icon";
import { moveIndex, typeahead, isOutside, openReducer } from "./keys";
import { Messages, describedBy } from "./Input";
import { cx } from "./cx";
export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
  hint?: string;
};
export type SelectProps = {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  label: string;
  hideLabel?: boolean;
  placeholder?: string;
  id?: string;
  name?: string;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  error?: string;
  hint?: string;
  fullWidth?: boolean;
  className?: string;
};
export function resolveSelected(options: SelectOption[], value?: string) {
  return options.find(o => o.value === value);
}
export function Select({
  options,
  value,
  defaultValue,
  onChange,
  label,
  hideLabel,
  placeholder = "Select",
  id,
  name,
  size,
  disabled,
  error,
  hint,
  fullWidth,
  className
}: SelectProps) {
  const uid = useId();
  const base = id ?? uid;
  const [local, setLocal] = useState(defaultValue);
  const current = value ?? local;
  const selected = resolveSelected(options, current);
  const [{
    open,
    active
  }, dispatch] = useReducer(openReducer, {
    open: false,
    active: -1
  });
  const root = useRef<HTMLDivElement>(null);
  const search = useRef({
    time: 0,
    text: ""
  });
  const flags = options.map(o => !!o.disabled);
  const index = selected && !selected.disabled ? options.indexOf(selected) : -1;
  const close = () => dispatch({
    type: "close"
  });
  function commit(i: number) {
    const option = options[i];
    if (option && !option.disabled) {
      setLocal(option.value);
      if (current !== option.value) onChange?.(option.value);
    }
    close();
  }
  function highlight(i: number) {
    if (open) dispatch({ type: "move", active: i });
    else commit(i);
  }
  useEffect(() => {
    const form = root.current?.closest("form");
    function reset() {
      setLocal(defaultValue);
      close();
    }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);
  function toggle(last = false) {
    dispatch({
      type: "toggle",
      active: index >= 0 ? index : moveIndex(last ? "End" : "Home", -1, options.length, "vertical", flags) ?? -1
    });
  }
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (isOutside(e.target as Node, root.current)) close();
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const list = document.getElementById(uid + "list")!;
    const trigger = document.getElementById(base)!;
    function position() {
      const rect = trigger.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      const flip = below < 330 && above > below;
      list.dataset.side = flip ? "top" : "bottom";
      list.style.maxHeight = Math.max(44, Math.min(320, (flip ? above : below) - 16)) + "px";
    }
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [open, base, uid]);
  useEffect(() => {
    if (open) document.getElementById(uid + active)?.scrollIntoView({
      block: "nearest"
    });
  }, [open, active, uid]);
  return <div ref={root} className={cx("ui-field", className, fullWidth && "w-full")} data-size={size}>
    <label id={uid + "label"} htmlFor={base} className={hideLabel ? "sr" : undefined}>{label}</label>
    <div className="ui-select-wrap">
      <button
        type="button"
        role="combobox"
        className="ui-select"
        id={base}
        value={current ?? ""}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(base, hint, error)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={uid + "list"}
        aria-labelledby={uid + "label " + base}
        aria-activedescendant={open && active >= 0 ? uid + active : undefined}
        onClick={() => toggle()}
        onBlur={close}
        onKeyDown={e => {
          const key = e.key;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (key === "Tab") {
            if (open) commit(active);
            return;
          }
          const next = moveIndex(key, active, options.length, "vertical", flags);
          if (open && key === "Escape") {
            e.stopPropagation();
            close();
          } else if (key === "Enter" || key === " ") {
            if (open) commit(active);
            else toggle();
          } else if (!open && ["ArrowDown", "ArrowUp"].includes(key)) {
            toggle(key === "ArrowUp");
          } else if (!open && (key === "Home" || key === "End")) {
            toggle(key === "End");
          } else if (next !== null) {
            highlight(next);
          } else if (key.length === 1) {
            const now = Date.now();
            const prev = search.current;
            const text = now - prev.time < 600 && prev.text !== key ? prev.text + key : key;
            search.current = {
              time: now,
              text
            };
            const hit = typeahead(options.map(o => o.disabled ? "" : o.label), text, open ? active : index);
            if (hit !== null) highlight(hit);
          } else return;
          e.preventDefault();
        }}
      >
        <span className={cx("ui-select-v", !selected && "is-ph")}>{selected?.label ?? placeholder}</span>
        <Icon name="down" className="ui-chev" />
      </button>
      <ul
        hidden={!open}
        className="ui-list"
        role="listbox"
        id={uid + "list"}
        aria-labelledby={uid + "label"}
        onMouseDown={e => e.preventDefault()}
      >
        {open && options.map((o, i) => <li
          key={o.value}
          className={cx("ui-option", active === i && "is-active")}
          id={uid + i}
          role="option"
          aria-selected={selected === o}
          aria-disabled={!!o.disabled}
          onClick={() => commit(i)}
        >
          <Icon name="check" className="ui-check" />{o.label}{o.hint && <small>{o.hint}</small>}
        </li>)}
      </ul>
    </div>
    {name && <input type="hidden" name={name} disabled={disabled} value={current ?? ""} />}
    <Messages id={base} hint={hint} error={error} />
  </div>;
}
