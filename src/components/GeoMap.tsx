"use client";
import React, { useRef, useState } from "react";
import { NavigationLink as Link } from "@/components/ui";
import { typeahead } from "@/lib/hooks";
import { normalizeRegionId, regionState, type GeoRegion, type RegionKind, nearestHit, nearestRegion } from "@/lib/region";

export const GEO_TOKENS = {
  base: { fill: "#171E2E", stroke: "#2A364F", strokeWidth: 0.9 },
  hover: { fill: "#243456", stroke: "#6B8CE0", strokeWidth: 1.3 },
  selected: { fill: "#3C5AA6", stroke: "#9BB6F7", strokeWidth: 1.8 },
  focus: { fill: "none", stroke: "#9BB6F7", strokeWidth: 2.4 },
  label: { fill: "#C9D4EE", stroke: "#0E1320", strokeWidth: 3 },
  eligible: { fill: "#243456", stroke: "#6B8CE0", strokeWidth: 0.9 },
  off: { fill: "#13151B", stroke: "#2A364F", strokeWidth: 0.9 },
};
export type GeoMapProps = {
  svgRef?: React.Ref<SVGSVGElement>; viewBoxOverride?: string; className?: string;
  kind: RegionKind; idBase: string; label: string; viewBox: string; regions: GeoRegion[];
  selected: string | null; onSelect: (id: string) => void; onZoom?: (id: string) => void; labels?: boolean;
  hrefFor?: (id: string) => string; disabled?: ReadonlySet<string>; highlight?: boolean;
  describe?: (row: GeoRegion) => string; onActive?: (id: string | null) => void; onInspect?: (id: string) => void;
};
const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
export { nearestRegion };
type RegionNode = SVGGElement | HTMLAnchorElement;
type BaseProps = Pick<GeoMapProps, "idBase" | "regions" | "onSelect" | "onZoom" | "hrefFor" | "disabled" | "highlight" | "describe" | "onInspect"> & {
  ordered: GeoRegion[];
  active: string | null;
  tab: GeoRegion | undefined;
  setFocused: (id: string | null) => void;
  setHover: React.Dispatch<React.SetStateAction<string | null>>;
};

function regionId(event: { currentTarget: EventTarget | null }) {
  return (event.currentTarget as RegionNode).dataset.id!;
}

const BaseLayer = React.memo(function BaseLayer({ ordered, regions, active, tab, idBase, onSelect, onZoom, hrefFor, disabled, highlight, describe, onInspect, setHover, setFocused }: BaseProps) {
  const pointer = useRef("");
  const typed = useRef({ q: "", at: 0 });
  const down = (event: React.PointerEvent<RegionNode>) => { pointer.current = event.pointerType; };
  const onHover = React.useCallback((event: React.PointerEvent<RegionNode>) => {
    if (event.pointerType === "touch") return;
    const id = regionId(event);
    React.startTransition(() => setHover(id));
  }, [setHover]);
  const leave = (event: React.MouseEvent<RegionNode>) => {
    const id = regionId(event);
    React.startTransition(() => setHover(previous => previous === id ? null : previous));
  };
  const focus = (event: React.FocusEvent<RegionNode>) => {
    if ((event.currentTarget as Element).matches(":focus-visible")) setFocused(regionId(event));
  };
  const blur = () => setFocused(null);
  const onPick = React.useCallback((event: React.MouseEvent<RegionNode>) => {
    const id = regionId(event);
    if (pointer.current === "touch") setHover(null);
    if (disabled?.has(id)) { event.preventDefault(); onInspect?.(id); return; }
    if (hrefFor) {
      if (pointer.current === "touch" && id !== active) { event.preventDefault(); onInspect?.(id); }
      return;
    }
    onSelect(id);
  }, [active, disabled, hrefFor, onInspect, onSelect, setHover]);
  const zoom = (event: React.MouseEvent<RegionNode>) => {
    if (!event.metaKey && !event.ctrlKey) onZoom?.(regionId(event));
  };
  const keyDown = (event: React.KeyboardEvent<RegionNode>) => {
    pointer.current = "";
    const id = regionId(event);
    const now = Date.now();
    const live = typed.current.q.length > 0 && now - typed.current.at <= 700;
    if (event.key === "Enter" || (event.key === " " && !live)) {
      if (hrefFor) {
        if (disabled?.has(id)) { event.preventDefault(); onInspect?.(id); return; }
        if (event.key === " ") {
          event.preventDefault();
          event.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        }
        return;
      }
      event.preventDefault();
      if (disabled?.has(id)) { onInspect?.(id); return; }
      (onZoom ?? onSelect)(id);
    } else if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      const next = nearestRegion(regions, id, directions[event.key]);
      if (next) document.getElementById(idBase + "-" + next)?.focus();
    } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      typed.current.q = now - typed.current.at > 700 ? event.key : typed.current.q + event.key;
      typed.current.at = now;
      const labels = [...regions].sort((left, right) => left.label.localeCompare(right.label, "en"));
      const from = labels.findIndex(row => row.id === id);
      const hit = typeahead(labels.map(row => row.label), typed.current.q, from < 0 ? -1 : from);
      if (hit != null || event.key === " ") event.preventDefault();
      if (hit != null) document.getElementById(idBase + "-" + labels[hit].id)?.focus();
    }
  };
  return <g data-layer="base">
      {ordered.map(row => {
        const { id } = row; const pressed = id === active; const off = !!disabled?.has(id);
        const token = off ? GEO_TOKENS.off : highlight ? GEO_TOKENS.eligible : GEO_TOKENS.base;
        const href = off ? undefined : hrefFor?.(id);
        const shared = {
          id: idBase + "-" + id, "data-region-id": id, "data-focus-state": pressed || undefined, "data-selected": pressed || undefined, "data-id": id,
          tabIndex: tab === row ? 0 : -1, "aria-label": describe ? describe(row) : onZoom ? "Zoom into " + row.label : row.label,
          cursor: off ? "not-allowed" : "pointer",
          onPointerDown: down, onPointerEnter: onHover, onPointerLeave: leave, onMouseLeave: leave,
          onFocus: focus, onBlur: blur, onClick: onPick, onDoubleClick: zoom, onKeyDown: keyDown,
        };
        const shape = <><path d={row.d} {...token} style={{ ...token, filter: "none" }}
            fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />{row.hit ? <circle cx={row.x} cy={row.y} r={row.hit} fill="transparent" /> : null}</>;
        return href
          ? <Link key={id} {...shared} href={href} prefetch={false}>{shape}</Link>
          : <g key={id} {...shared} role={hrefFor ? "link" : "button"} aria-disabled={off || undefined} aria-pressed={hrefFor ? undefined : pressed}>{shape}</g>;
      })}</g>;
});

export function GeoMap({ svgRef, viewBoxOverride, className, kind, idBase, label, viewBox, regions, selected, onSelect, onZoom, labels = true, hrefFor, disabled, highlight, describe, onActive, onInspect }: GeoMapProps) {
  const [hover, setHover] = useState<string | null>(null); const [focused, setFocused] = useState<string | null>(null);
  const ordered = React.useMemo(() => [...regions].sort((left, right) => Number(!!left.hit) - Number(!!right.hit)), [regions]);
  const byId = React.useMemo(() => new Map(regions.map(row => [row.id, row])), [regions]);
  const fallback = React.useMemo(() => regions.find(row => row.featured) ?? regions[0], [regions]);
  const postal = kind === "district" && regions.length ? regionState(regions[0].id) : undefined;
  const active = normalizeRegionId(kind, selected, postal);
  const tab = active ? byId.get(active) ?? fallback : fallback;
  const hot = hover === active ? null : hover;
  React.useLayoutEffect(() => {
    if (!hot) return;
    const node = document.getElementById(idBase + "-" + hot);
    node?.setAttribute("data-hovered", "true");
    return () => node?.removeAttribute("data-hovered");
  }, [hot, idBase, regions]);
  React.useEffect(() => { onActive?.(hover ?? focused); }, [hover, focused, onActive]);
  const labelLayer = React.useMemo(() => (<g data-layer="labels" pointerEvents="none" aria-hidden="true">{labels && kind !== "county" && regions.map(row => {
        if (kind === "state" && /^(CT|DE|DC|MA|MD|NH|NJ|RI|VT|HI)$/.test(row.id)) return null;
        const fill = disabled?.has(row.id) ? "#6E7687" : active === row.id ? "#FFFFFF" : GEO_TOKENS.label.fill;
        return <text key={row.id} x={row.x} y={row.y} {...GEO_TOKENS.label} fill={fill}
          fontSize={kind === "state" ? 11 : 13} textAnchor="middle" dominantBaseline="central" paintOrder="stroke">{row.short ?? row.label}</text>; })}</g>), [labels, kind, regions, active, disabled]);
  const clear = () => React.startTransition(() => setHover(null)); const overlay = (layer: "hover" | "selected" | "focus", id: string | null) => {
    const row = id ? byId.get(id) : undefined; const token = GEO_TOKENS[layer];
    const paint = layer === "hover" && id && disabled?.has(id) ? { fill: "none", stroke: GEO_TOKENS.hover.stroke, strokeWidth: GEO_TOKENS.hover.strokeWidth } : token;
    return <g data-layer={layer} pointerEvents="none" aria-hidden="true">
      {row && <path data-region-id={id} className={layer === "selected" ? "geo-sel" : "geo-" + layer} aria-hidden="true" pointerEvents="none" d={row.d} fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        {...paint} />}</g>; };
  const touch = useRef(false);
  const snap = (event: React.MouseEvent<SVGSVGElement>) => {
    if (kind !== "state" || !touch.current || event.detail === 0) return;
    const target = event.target as Element;
    const id = target.closest("[data-id]")?.getAttribute("data-id");
    const own = id ? byId.get(id) : undefined;
    if (own && (!own.hit || target.tagName.toLowerCase() === "path")) return;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const next = nearestHit(regions, point.x, point.y, 22 / matrix.a);
    if (!next || next === own?.id) return;
    event.preventDefault();
    event.stopPropagation();
    setHover(null);
    if (hrefFor || disabled?.has(next)) onInspect?.(next);
    else onSelect(next);
  };
  return <svg ref={svgRef} data-hovered={hot ? true : undefined} data-geo={kind} viewBox={viewBoxOverride ?? viewBox} role="group" aria-label={label + ". Arrow keys move between regions."}
    className={className ?? "block w-full h-auto overflow-visible"} style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
    onPointerDownCapture={event => { touch.current = event.pointerType === "touch"; }}
    onClickCapture={snap} onClick={snap}
    onPointerLeave={clear} onMouseLeave={clear} onPointerCancel={clear} onTouchStart={clear}>
    <BaseLayer {...{ ordered, regions, active, tab, idBase, onSelect, onZoom, hrefFor, disabled, highlight, describe, onInspect, setHover, setFocused }} />
    {overlay("hover", hot)}
    {overlay("selected", active)}
    {overlay("focus", focused)}
    {labelLayer}
  </svg>;
}
