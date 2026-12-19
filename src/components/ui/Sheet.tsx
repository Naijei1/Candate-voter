"use client";

import React, { ReactNode, RefObject, useEffect, useRef, useId, useState } from "react";
import { type IconName } from "./Icon";
import { Button } from "./Button";
import { usePathname } from "next/navigation";
import { cx } from "./cx";
export type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: "right" | "left" | "bottom";
  children: ReactNode;
  footer?: ReactNode;
  initialFocus?: RefObject<HTMLElement | null>;
  closeOnNavigate?: boolean;
};
export function lockScroll(doc: Document) {
  const root = doc.documentElement;
  const {
    overflow,
    paddingRight
  } = root.style;
  const gap = (doc.defaultView?.innerWidth ?? root.clientWidth) - root.clientWidth;
  if (gap > 0) root.style.paddingRight = gap + (parseFloat(doc.defaultView!.getComputedStyle(root).paddingRight) || 0) + "px";
  root.style.overflow = "hidden";
  return () => {
    Object.assign(root.style, {
      overflow,
      paddingRight
    });
  };
}
export function SheetTrigger({
  label,
  icon,
  className,
  children
}: {
  label: string;
  icon?: IconName;
  className?: string;
  children: (api: {
    open: boolean;
    setOpen: (v: boolean) => void;
  }) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return <><Button
    className={className}
    variant={icon ? "icon" : "secondary"}
    aria-label={label}
    aria-haspopup="dialog"
    aria-expanded={open}
    leadingIcon={icon}
    onClick={() => setOpen(true)}
  >{label}
  </Button>{children({
    open,
    setOpen
  })}</>;
}
export function Sheet({
  open,
  onClose,
  title,
  side = "right",
  children,
  footer,
  initialFocus,
  closeOnNavigate = true
}: SheetProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const previous = useRef(path);
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (previous.current !== path && closeOnNavigate && open) onClose();
    previous.current = path;
  }, [path, open, closeOnNavigate, onClose]);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    const timer = setTimeout(() => setMounted(false), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160);
    return () => clearTimeout(timer);
  }, [open, mounted]);
  useEffect(() => {
    if (!mounted) return;
    const el = dialog.current!;
    const before = document.activeElement as HTMLElement;
    const restore = lockScroll(document);
    el.showModal();
    (initialFocus?.current ?? el.querySelector("button"))?.focus();
    return () => {
      if (el.open) el.close();
      restore();
      before?.focus();
    };
  }, [mounted, initialFocus]);
  return <dialog
    className={cx("ui-sheet", mounted && !open && "is-closing")}
    ref={dialog}
    data-side={side}
    aria-labelledby={id}
    onClose={() => {
      if (open) onClose();
    }}
    onCancel={e => {
      e.preventDefault();
      onClose();
    }}
    onSubmit={e => {
      if (!e.defaultPrevented) onClose();
    }}
    onClick={e => {
      if (e.target === e.currentTarget || closeOnNavigate && (e.target as HTMLElement).closest("a[href]")) onClose();
    }}
  >
    <div className="ui-sheet-h">
      <h2 id={id}>{title}</h2>
      <Button variant="icon" aria-label="Close" leadingIcon="close" onClick={onClose} />
    </div>
    <div className="ui-sheet-b">{children}</div>{footer && <footer className="ui-sheet-f">{footer}</footer>}
  </dialog>;
}
