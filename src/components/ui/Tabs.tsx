"use client";
import React, { ReactNode, useState, useId } from "react";
import { moveIndex } from "./keys";
import { cx } from "./cx";
export type TabItem = { id: string; label: ReactNode; panel?: ReactNode; count?: number; disabled?: boolean; };
export type TabsProps = { panelId?: string; label: string; tabs: TabItem[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; variant?: "underline" | "segmented"; size?: "sm" | "md"; idBase?: string; fullWidth?: boolean; };
export function Tabs({ panelId, label, tabs, value, defaultValue, onChange, variant = "underline", size, idBase, fullWidth }: TabsProps) {
  const uid = useId(); const base = idBase ?? uid; const [local, setLocal] = useState(defaultValue);
  const selected = tabs.find(t => t.id === (value ?? local) && !t.disabled) ?? tabs.find(t => !t.disabled);
  function choose(id: string) { setLocal(id); onChange?.(id); }
  return <><div role="tablist" aria-label={label} className={cx("ui-tabs", "ui-tabs--" + variant, fullWidth && "w-full")} data-size={size} >
    {tabs.map((t, i) => <button type="button" key={t.id} className={cx("ui-tab", variant === "segmented" && selected === t && "ui-tabs-ind")} role="tab" id={base + "-tab-" + t.id}
      aria-controls={t.panel != null ? base + "-" + t.id : panelId}
      aria-selected={selected === t} tabIndex={selected === t ? 0 : -1} disabled={t.disabled}
      onClick={() => choose(t.id)}
      onKeyDown={e => {
        const next = moveIndex(e.key, i, tabs.length, "horizontal", tabs.map(t => !!t.disabled));
        if (next === null) return;
        e.preventDefault(); choose(tabs[next].id); document.getElementById(base + "-tab-" + tabs[next].id)?.focus(); }} >{t.label}{t.count != null && <span className="ui-badge">{t.count}</span>}</button>)}</div>
    {tabs.map(t => t.panel != null && <section key={t.id} role="tabpanel" tabIndex={0} id={base + "-" + t.id} aria-labelledby={base + "-tab-" + t.id} hidden={selected !== t} >{t.panel}</section>)}</>; }
