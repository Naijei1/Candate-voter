"use client";
import { lockScroll } from "@/lib/hooks";
import { useEffect, useRef, type RefObject } from "react";

export const ASK_DOCK_MQ = "(min-width:1280px)";

export function askDocked(): boolean {
  return typeof window !== "undefined" && window.matchMedia(ASK_DOCK_MQ).matches;
}

function sizeModal(dialog: HTMLDialogElement) {
  const view = window.visualViewport;
  if (!view) {
    dialog.style.height = "";
    dialog.style.top = "";
    return;
  }
  dialog.style.height = `${view.height}px`;
  dialog.style.top = `${view.offsetTop}px`;
}

function clearSize(dialog: HTMLDialogElement) {
  dialog.style.height = "";
  dialog.style.top = "";
}

export function useAskDrawer(open: boolean, modal: boolean, dialog: RefObject<HTMLDialogElement | null>) {
  const unlock = useRef<(() => void) | null>(null);
  useEffect(() => {
    const node = dialog.current;
    const root = document.documentElement;
    if (!open || !node) {
      if (node?.open) node.close();
      unlock.current?.();
      unlock.current = null;
      delete root.dataset.ask;
      if (node) clearSize(node);
      return;
    }
    if (modal) {
      if (node.open && !node.matches(":modal")) node.close();
      if (!node.open) node.showModal();
      unlock.current ??= lockScroll(document);
      sizeModal(node);
    } else {
      if (node.open) node.close();
      node.show();
      unlock.current?.();
      unlock.current = null;
      clearSize(node);
    }
    root.dataset.ask = "open";
    const view = window.visualViewport;
    const onView = () => { if (modal && node.open) sizeModal(node); };
    view?.addEventListener("resize", onView);
    view?.addEventListener("scroll", onView);
    return () => {
      view?.removeEventListener("resize", onView);
      view?.removeEventListener("scroll", onView);
    };
  }, [open, modal, dialog]);
  useEffect(() => () => {
    unlock.current?.();
    unlock.current = null;
    delete document.documentElement.dataset.ask;
    const node = dialog.current;
    if (node?.open) node.close();
    if (node) clearSize(node);
  }, [dialog]);
}
