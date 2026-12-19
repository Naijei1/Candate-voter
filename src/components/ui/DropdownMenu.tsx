"use client";

import React, { ReactNode, useLayoutEffect, useRef, useState, useId, useEffect } from "react";
import { Icon, type IconName } from "./Icon";
import { Button, type ButtonVariant } from "./Button";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { moveIndex, typeahead, isOutside } from "./keys";
import { cx } from "./cx";
export type MenuItem = {
  kind: "link";
  label: string;
  href: string;
  icon?: IconName;
  badge?: string | number;
  danger?: boolean;
  current?: boolean;
} | {
  kind: "button";
  label: string;
  onSelect: () => void;
  icon?: IconName;
  badge?: string | number;
  danger?: boolean;
  disabled?: boolean;
} | {
  kind: "divider";
} | {
  kind: "heading";
  label: string;
};
export type DropdownMenuProps = {
  label: string;
  trigger: ReactNode;
  triggerVariant?: ButtonVariant;
  size?: "sm" | "md";
  triggerClassName?: string;
  triggerLabel?: string;
  items?: MenuItem[];
  header?: ReactNode;
  panel?: ReactNode;
  align?: "start" | "end";
  width?: number;
  current?: boolean;
  defaultOpen?: boolean;
};
export function focusableIndexes(items: MenuItem[]) {
  return items.flatMap((item, i) => item.kind === "link" || item.kind === "button" && !item.disabled ? [i] : []);
}
export function DropdownMenu({
  label,
  trigger,
  size,
  triggerLabel,
  triggerVariant = "ghost",
  triggerClassName,
  items = [],
  header,
  panel,
  align = "start",
  width,
  current,
  defaultOpen = false
}: DropdownMenuProps) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const last = useRef(false);
  const path = usePathname();
  const old = useRef(path);
  const isPanel = !!panel;
  useEffect(() => {
    if (old.current !== path) setOpen(false);
    old.current = path;
  }, [path]);
  function close() {
    setOpen(false);
    button.current?.focus();
  }
  useLayoutEffect(() => {
    const box = menu.current;
    if (!open || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.right > innerWidth) box.dataset.align = "end";
    const left = box.getBoundingClientRect().left;
    if (left < 12) box.style.translate = 12 - left + "px 0";
    if (rect.bottom > innerHeight && rect.top > innerHeight / 2) box.dataset.side = "top";
    const nodes = box.querySelectorAll<HTMLElement>(isPanel ? "a[href],button:enabled,input:enabled,[tabindex='0']" : "[role=menuitem]:not(:disabled)");
    (nodes[last.current ? nodes.length - 1 : 0] ?? box).focus();
    function outside(e: PointerEvent) {
      if (isOutside(e.target as Node, root.current)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, isPanel]);
  const enabled = focusableIndexes(items);
  return <div
    className="ui-menu-wrap"
    ref={root}
    onKeyDown={e => {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      if (e.key === "Tab" && open && !panel) setTimeout(() => setOpen(false), 0);
    }}
    onBlur={e => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }}
  >
    <Button
      ref={button}
      variant={triggerVariant}
      size={size}
      aria-label={triggerLabel ?? label}
      className={triggerClassName}
      aria-current={current ? "page" : undefined}
      aria-expanded={open}
      aria-controls={id}
      aria-haspopup={panel ? "dialog" : "menu"}
      onClick={() => {
        last.current = false;
        setOpen(!open);
      }}
      onKeyDown={e => {
        if (["ArrowUp", "ArrowDown"].includes(e.key)) {
          e.preventDefault();
          last.current = e.key === "ArrowUp";
          setOpen(true);
        }
      }}
    >{trigger}
    </Button>
    {open && <div
      role={panel ? "dialog" : "menu"}
      aria-label={label}
      onClick={e => {
        if (panel && (e.target as HTMLElement).closest("a[href]")) close();
      }}
      id={id}
      ref={menu}
      tabIndex={-1}
      data-align={align}
      style={{
        width
      }}
      className="ui-menu"
      onKeyDown={e => {
        if (panel) return;
        const target = e.target as HTMLElement;
        if (e.key === " " && target.matches("a[role=menuitem]")) {
          e.preventDefault();
          target.click();
          return;
        }
        const i = Number(target.dataset.index ?? -1);
        const next = moveIndex(e.key, i, items.length, "vertical", items.map((_, j) => !enabled.includes(j))) ?? (e.key.length === 1 ? typeahead(items.map((item, j) => enabled.includes(j) && "label" in item ? item.label : ""), e.key, i) : null);
        if (next !== null) {
          e.preventDefault();
          document.getElementById(id + next)?.focus();
        }
      }}
    >
      {header}{panel ?? items.map((item, i) => {
        if (item.kind === "divider") return <div key={i} role="separator" className="ui-menu-sep" />;
        if (item.kind === "heading") return <div key={i} role="presentation" className="ui-menu-h">{item.label}</div>;
        const props = {
          role: "menuitem",
          tabIndex: -1,
          id: id + i,
          "data-index": i,
          className: cx("ui-menu-item", item.danger && "is-danger")
        };
        const content = <>{item.icon && <Icon name={item.icon} />}{item.label}{item.badge != null && <span className="ui-badge">{item.badge}</span>}</>;
        return item.kind === "link" ? <Link key={i} {...props} href={item.href} aria-current={item.current ? "page" : undefined} onClick={close}>{content}
        </Link> : <button
          key={i}
          {...props}
          type="button"
          disabled={item.disabled}
          onClick={() => {
            close();
            item.onSelect();
          }}
        >{content}
        </button>;
      })}
    </div>}
  </div>;
}
