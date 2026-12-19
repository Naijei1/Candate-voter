"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
export function lockScroll(doc: Document) {
  const root = doc.documentElement; const { overflow, paddingRight } = root.style; const gap = (doc.defaultView?.innerWidth ?? root.clientWidth) - root.clientWidth;
  if (gap > 0) root.style.paddingRight = gap + (parseFloat(doc.defaultView!.getComputedStyle(root).paddingRight) || 0) + "px"; root.style.overflow = "hidden";
  return () => { Object.assign(root.style, { overflow, paddingRight }); }; }
export type NavKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End";
export type Axis = "vertical" | "horizontal";
export function moveIndex(key: string, current: number, count: number, axis: Axis = "vertical", disabled: boolean[] = []): number | null {
  if (count <= 0) return null;
  const prev = axis === "vertical" ? "ArrowUp" : "ArrowLeft"; const next = axis === "vertical" ? "ArrowDown" : "ArrowRight"; const step = (from: number, dir: 1 | -1) => {
    for (let i = 1; i <= count; i++) { const at = (((from + dir * i) % count) + count) % count; if (!disabled[at]) return at; }
    return null; };
  if (key === next) return step(current < 0 ? -1 : current, 1);
  if (key === prev) return step(current < 0 ? 0 : current, -1);
  if (key === "Home") return step(-1, 1);
  if (key === "End") return step(0, -1); return null; }
export function isOutside(target: Node | null, ...roots: Array<Node | null>): boolean { return !!target && roots.every((root) => !root || !root.contains(target)); }

export function typeahead(labels: string[], query: string, from: number): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const n = labels.length; for (let i = 1; i <= n; i++) { const at = (from + i) % n; if (labels[at].toLowerCase().startsWith(q)) return at; }
  return null; }

export function useMenu(defaultOpen: boolean, isPanel: boolean) {
  const id = useId(); const [open, setOpen] = useState(defaultOpen); const root = useRef<HTMLDivElement>(null); const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null); const last = useRef(false); const path = usePathname(); const old = useRef(path); 
  useEffect(() => { if (old.current !== path) setOpen(false); old.current = path; }, [path]);
  function close() { setOpen(false); button.current?.focus(); }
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
    function outside(e: PointerEvent) { if (isOutside(e.target as Node, root.current)) setOpen(false); }
    document.addEventListener("pointerdown", outside); return () => document.removeEventListener("pointerdown", outside); }, [open, isPanel]);
  return { id, open, setOpen, root, menu, button, last, close };
}

export function useSheet(open: boolean, onClose: () => void, closeOnNavigate: boolean, initialFocus?: React.RefObject<HTMLElement | null>) {
  const id = useId(); const dialog = useRef<HTMLDialogElement>(null); const path = usePathname(); const previous = useRef(path);
  useEffect(() => { if (previous.current !== path && closeOnNavigate && open) onClose(); previous.current = path; }, [path, open, closeOnNavigate, onClose]);
  useEffect(() => {
    if (!open) return;
    const el = dialog.current!; const before = document.activeElement as HTMLElement; const restore = lockScroll(document); el.showModal();
    (initialFocus?.current ?? el.querySelector("button"))?.focus(); return () => { if (el.open) el.close(); restore(); before?.focus(); }; }, [open, initialFocus]);
  return { id, dialog };
}
