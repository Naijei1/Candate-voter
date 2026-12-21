"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Chevron } from "@/components/ui";
import { isOutside, moveIndex, typeahead } from "@/lib/hooks";

export type SelectMenuOption = { value: string; label: string; hint?: string; tone?: string; disabled?: boolean };
type Props = { label: string; value: string; options: SelectMenuOption[]; onChange: (value: string) => void; id?: string; name?: string };

export function SelectMenu({ label, value, options, onChange, id, name }: Props) {
  const auto = useId(), base = id ?? auto, root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [active, setActive] = useState(-1);
  const selected = Math.max(0, options.findIndex(o => o.value === value)), off = options.map(o => !!o.disabled), current = options[selected];
  useEffect(() => { if (!open) return; const out = (e: PointerEvent) => { if (isOutside(e.target as Node, root.current)) setOpen(false); };
    document.addEventListener("pointerdown", out); return () => document.removeEventListener("pointerdown", out); }, [open]);
  useEffect(() => { if (open) document.getElementById(`${base}-o${active}`)?.scrollIntoView({ block: "nearest" }); }, [open, active, base]);
  const show = () => { setActive(selected); setOpen(true); };
  const pick = (i: number) => { if (i < 0 || off[i]) return; onChange(options[i].value); setOpen(false); };
  function onKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === "Tab") { setOpen(false); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); return; }
    const next = moveIndex(e.key, active, options.length, "vertical", off) ?? (e.key.length === 1 ? typeahead(options.map(o => o.disabled ? "" : o.label), e.key, active) : null);
    if (next !== null) { e.preventDefault(); setActive(next); }
  }
  return <div className="field ui-field sm-wrap" ref={root}>
    <label id={`${base}-l`} htmlFor={base}>{label}</label>
    <button id={base} type="button" role="combobox" className="ui-select sm-btn" aria-labelledby={`${base}-l ${base}-v`} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${base}-list`}
      aria-activedescendant={open && active >= 0 ? `${base}-o${active}` : undefined} onClick={() => open ? setOpen(false) : show()} onKeyDown={onKey}
      onBlur={e => { if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <span id={`${base}-v`} className="sm-val">{current?.label}</span><Chevron /></button>
    <ul id={`${base}-list`} role="listbox" aria-labelledby={`${base}-l`} className="sm-list" hidden={!open}>
      {options.map((o, i) => <li key={o.value} id={`${base}-o${i}`} role="option" aria-selected={i === selected} aria-disabled={o.disabled || undefined} data-active={i === active || undefined}
        className="sm-opt" onPointerDown={e => e.preventDefault()} onPointerMove={() => setActive(i)} onClick={() => pick(i)}>
        <svg className="sm-check" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
        <span className="sm-lab">{o.label}</span>{o.hint && <small className={o.tone}>{o.hint}</small>}</li>)}</ul>
    {name && <input type="hidden" name={name} value={value} />}
  </div>;
}
