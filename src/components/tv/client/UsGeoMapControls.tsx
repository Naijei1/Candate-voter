"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";

type Mark = { code: string; d: string };

const ARROW: Record<string, readonly [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const ZOOM_MS = 650;
const ZOOM_MARGIN = 0.004;

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Fits the state into a top-aligned box `aspect` (height / width) of the map's width, matching the view it hands off to. */
function zoomFrame(svg: SVGSVGElement, el: HTMLElement, aspect?: number): string | null {
  const path = el.querySelector("path");
  const [, , width, height] = (svg.getAttribute("viewBox") ?? "0 0 960 600").split(" ").map(Number);
  if (!path || !width || !height) return null;
  const area = path.getBBox();
  const boxHeight = Math.min(height, width * (aspect ?? height / width));
  const margin = width * ZOOM_MARGIN;
  const scale = Math.min((width - margin * 2) / area.width, (boxHeight - margin * 2) / area.height);
  const tx = width / 2 - (area.x + area.width / 2) * scale;
  const ty = boxHeight / 2 - (area.y + area.height / 2) * scale;
  return `translate(${tx}px, ${ty}px) scale(${scale})`;
}

function stateOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? (target.closest("[data-code]") as HTMLElement | null) : null;
}

function mark(el: HTMLElement | null): Mark | null {
  const d = el?.querySelector("path")?.getAttribute("d");
  return el && d ? { code: el.dataset.code ?? "", d } : null;
}

/** The nearest state in the arrow's direction, by label anchor. */
function neighbor(all: HTMLElement[], here: HTMLElement, [dx, dy]: readonly [number, number]): HTMLElement | null {
  const x = Number(here.dataset.x);
  const y = Number(here.dataset.y);
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of all) {
    if (el === here) continue;
    const vx = Number(el.dataset.x) - x;
    const vy = Number(el.dataset.y) - y;
    const along = vx * dx + vy * dy;
    if (along <= 0) continue;
    const score = (vx * vx + vy * vy) / along;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

/**
 * Keyboard, hover and zoom for a server-rendered `UsGeoMap`. One state holds the tab stop;
 * arrow keys move between neighbours. Hovered and focused outlines are redrawn on top so
 * shared borders never hide the highlight.
 */
export function UsGeoMapControls({
  children,
  onHot,
  onZoom,
  zoomedFrom,
  zoomAspect,
  className,
}: {
  children: ReactNode;
  onHot?: (code: string | null) => void;
  onZoom?: (code: string) => void;
  /** Set when returning from a zoomed state: the map starts zoomed in on it and eases back out. */
  zoomedFrom?: string;
  /** Height / width of the view the zoom hands off to. */
  zoomAspect?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Mark | null>(null);
  const [focus, setFocus] = useState<Mark | null>(null);
  const [zooming, setZooming] = useState(Boolean(zoomedFrom));
  const moving = useRef(Boolean(zoomedFrom));
  const [clipped, setClipped] = useState(Boolean(zoomedFrom));
  const timer = useRef<number | undefined>(undefined);
  const viewBox = useRef("0 0 960 600");

  useEffect(() => {
    viewBox.current = box.current?.querySelector("svg.geo")?.getAttribute("viewBox") ?? viewBox.current;
    return () => window.clearTimeout(timer.current);
  }, []);

  useLayoutEffect(() => {
    if (!zoomedFrom) return;
    const svg = box.current?.querySelector<SVGSVGElement>("svg.geo");
    const group = svg?.querySelector<SVGGElement>(".geo-g");
    const el = box.current?.querySelector<HTMLElement>(`[data-code="${zoomedFrom}"]`);
    const frame = svg && el ? zoomFrame(svg, el, zoomAspect) : null;
    // The zoomed view can be much taller than the map; bring the map back if the page shrank past it.
    box.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    const land = () => {
      moving.current = false;
      setClipped(false);
      setZooming(false);
      el?.classList.remove("target");
      if (el) {
        for (const other of Array.from(box.current?.querySelectorAll<HTMLElement>("[data-code]") ?? [])) other.tabIndex = other === el ? 0 : -1;
        el.focus({ preventScroll: true });
      }
    };
    if (!group || !el || !frame || reducedMotion()) {
      land();
      return;
    }
    el.classList.add("target");
    group.style.transition = "none";
    group.style.transform = frame;
    group.getBoundingClientRect();
    const raf = window.requestAnimationFrame(() => {
      group.style.transition = "";
      group.style.transform = "";
      setZooming(false);
      timer.current = window.setTimeout(land, ZOOM_MS);
    });
    return () => window.cancelAnimationFrame(raf);
    // Runs once, on the mount that follows a zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const states = () => Array.from(box.current?.querySelectorAll<HTMLElement>("[data-code]") ?? []);

  const takeStop = (el: HTMLElement) => {
    for (const other of states()) other.tabIndex = other === el ? 0 : -1;
  };

  const zoom = (el: HTMLElement) => {
    if (!onZoom || zooming) return;
    const code = el.dataset.code ?? "";
    const svg = box.current?.querySelector<SVGSVGElement>("svg.geo");
    const group = svg?.querySelector<SVGGElement>(".geo-g");
    const frame = svg ? zoomFrame(svg, el, zoomAspect) : null;
    if (!group || !frame || reducedMotion()) {
      onZoom(code);
      return;
    }
    moving.current = true;
    setClipped(true);
    setHover(null);
    setFocus(null);
    setZooming(true);
    el.classList.add("target");
    group.style.transform = frame;
    timer.current = window.setTimeout(() => onZoom(code), ZOOM_MS);
  };

  const onPointerOver = (event: PointerEvent<HTMLDivElement>) => {
    if (moving.current) return;
    const el = stateOf(event.target);
    const next = mark(el);
    if (next?.code === hover?.code) return;
    setHover(next);
    onHot?.(next?.code ?? focus?.code ?? null);
  };

  const onPointerLeave = () => {
    setHover(null);
    onHot?.(focus?.code ?? null);
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const el = stateOf(event.target);
    if (!el) return;
    takeStop(el);
    if (!el.matches(":focus-visible")) return;
    setFocus(mark(el));
    onHot?.(el.dataset.code ?? null);
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (stateOf(event.relatedTarget) && box.current?.contains(event.relatedTarget as Node)) return;
    setFocus(null);
    onHot?.(hover?.code ?? null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const el = stateOf(event.target);
    if (!el) return;
    if (el.dataset.zoom !== undefined && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      zoom(el);
      return;
    }
    const all = states();
    let next: HTMLElement | null = null;
    if (event.key === "Home") next = all[0] ?? null;
    else if (event.key === "End") next = all[all.length - 1] ?? null;
    else if (ARROW[event.key]) next = neighbor(all, el, ARROW[event.key]);
    else return;
    event.preventDefault();
    if (!next) return;
    takeStop(next);
    next.focus();
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const el = stateOf(event.target);
    if (!el || el.dataset.zoom === undefined || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    zoom(el);
  };

  return (
    <div
      ref={box}
      className={`geo-box${zooming ? " zooming" : ""}${clipped ? " moving" : ""}${className ? ` ${className}` : ""}`}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      onClick={onClick}
    >
      {children}
      <svg className="geo-over" viewBox={viewBox.current} aria-hidden="true" focusable="false">
        {hover && hover.code !== focus?.code ? <path className="geo-hov" d={hover.d} /> : null}
        {focus ? <path className="geo-foc" d={focus.d} /> : null}
      </svg>
    </div>
  );
}
