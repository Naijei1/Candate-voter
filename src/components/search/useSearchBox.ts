import { withBasePath } from "@/lib/client-core";
import { useCallback, useContext, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { loadIndex, optionsFor, searchAll } from "@/lib/search/client";
import { searchIndex } from "@/lib/search/score";
import type { IndexEntry } from "@/lib/model";
import type { Jump } from "@/lib/search/jumps";

export function nextActive(key: string, active: number, count: number) {
  if (!count) return -1;
  if (key === "ArrowUp") return active <= 0 ? count - 1 : active - 1;
  return key === "ArrowDown" ? (active + 1) % count : active;
}
export function keyIntent(key: string, active: number, open: boolean, mode: Props["mode"] = "header") {
  if (key === "Escape") return open ? "close" : mode === "header" ? "blur" : "native";
  if (key === "Enter") return open && active >= 0 ? "select" : "submit";
  if (key === "Tab") return "close";
  if (key === "ArrowDown" || key === "ArrowUp") return "move";
  return "native";
}
export function initialActive(mode: Props["mode"], expanded: boolean, q: string) {
  return mode === "header" && expanded && q ? 0 : -1;
}
export type Option = IndexEntry | Jump;
export type Props = {
  id: string;
  mode: "header" | "page";
  initialQuery?: string;
  autoFocus?: boolean;
  jumps?: Jump[];
  onNavigate?: () => void;
};
export function useSearchBox({ id, mode, initialQuery = "", jumps, onNavigate }: Props) {
  const router = useContext(AppRouterContext);
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [index, setIndex] = useState<IndexEntry[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [term, setTerm] = useState("");
  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const timer = setTimeout(() => setTerm(q), 60);
    return () => clearTimeout(timer);
  }, [q]);
  const rows = useMemo(() => (term && term === q ? searchIndex(index, term, 16) : []), [index, term, q]);
  const jumpList = mode === "header" ? jumps ?? [] : [];
  const idle = !q && open && jumpList.length > 0;
  const options: Option[] = q ? optionsFor(rows, q) : jumpList;
  const expanded = idle || (!!q && open && status === "ready" && term === q);
  const current = active >= 0 ? active : initialActive(mode, expanded, q);
  function load() {
    if (status === "ready" || status === "loading") return;
    setStatus("loading");
    loadIndex().then(
      (entries) => {
        setIndex(entries);
        setStatus("ready");
      },
      () => setStatus("error"),
    );
  }
  const close = useCallback(() => {
    setOpen(false);
    setActive(-1);
  }, []);
  function select(entry: Option = searchAll(q)) {
    close();
    if (!router) location.assign(withBasePath(entry.h));
    else if (mode === "page" && entry.h.startsWith("/search?")) router.replace(entry.h);
    else router.push(entry.h);
    onNavigate?.();
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const intent = keyIntent(event.key, current, expanded, mode);
    if (intent === "native") return;
    if (event.key !== "Tab") event.preventDefault();
    if (event.key === "Escape") event.stopPropagation();
    if (intent === "blur") {
      event.currentTarget.blur();
      onNavigate?.();
    }
    if (intent === "close") close();
    if (intent === "select") select(options[current]);
    if (intent === "submit") select();
    if (intent === "move" && (q ? status === "ready" : jumpList.length > 0)) {
      setOpen(true);
      if (q) setTerm(q);
      const count = !q ? jumpList.length : term === q ? options.length : optionsFor(searchIndex(index, q, 16), q).length;
      const next = nextActive(event.key, current, count);
      setActive(next);
      requestAnimationFrame(() =>
        document.getElementById(id + "-opt-" + next)?.scrollIntoView({ block: "nearest" }),
      );
    }
  }
  return {
    query,
    status,
    active: current,
    expanded,
    idle,
    open,
    rows,
    options,
    setActive,
    onKeyDown,
    select,
    close,
    onFocus() {
      load();
      setOpen(true);
    },
    onPointerEnter: load,
    change(value: string) {
      setQuery(value);
      setOpen(true);
      setActive(-1);
    },
  };
}
