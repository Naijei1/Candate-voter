"use client";
import React, { useRef, useState } from "react"; import { normalizeRegionId, regionState, type GeoRegion, type RegionKind, nearestRegion } from "@/lib/region"; import { withBasePath } from "@/lib/client";

export const GEO_TOKENS = { base: { fill: "#171E2E", stroke: "#2A364F", strokeWidth: 0.9 }, featured: { fill: "#1E2B45", stroke: "#3D5584", strokeWidth: 1 },
  hover: { fill: "#243456", stroke: "#6B8CE0", strokeWidth: 1.3 }, selected: { fill: "#3C5AA6", stroke: "#9BB6F7", strokeWidth: 1.8 },
  focus: { fill: "none", stroke: "#9BB6F7", strokeWidth: 2.4 }, label: { fill: "#C9D4EE", stroke: "#0E1320", strokeWidth: 3 }, };
export type GeoMapProps = {
  svgRef?: React.Ref<SVGSVGElement>; viewBoxOverride?: string; className?: string;
  kind: RegionKind; idBase: string; label: string; viewBox: string; regions: GeoRegion[];
  selected: string | null; onSelect: (id: string) => void; onZoom?: (id: string) => void; labels?: boolean;
};
const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
export { nearestRegion };
type BaseProps = Pick<GeoMapProps, "idBase" | "regions" | "onSelect" | "onZoom"> & {
  ordered: GeoRegion[];
  byId: Map<string, GeoRegion>;
  active: string | null;
  tab: GeoRegion | undefined;
  setFocused: (id: string | null) => void;
  setHover: React.Dispatch<React.SetStateAction<string | null>>;
};

const BaseLayer = React.memo(function BaseLayer({ ordered, regions, byId, active, tab, idBase, onSelect, onZoom, setHover, setFocused }: BaseProps) {
  const pointer = useRef("");
  const down = (event: React.PointerEvent<SVGGElement>) => { pointer.current = event.pointerType; };
  const onHover = React.useCallback((event: React.PointerEvent<SVGGElement>) => {
    if (event.pointerType === "touch") return;
    const id = event.currentTarget.dataset.id!;
    React.startTransition(() => setHover(id));
  }, [setHover]);
  const leave = (event: React.MouseEvent<SVGGElement>) => {
    const id = event.currentTarget.dataset.id;
    React.startTransition(() => setHover(previous => previous === id ? null : previous));
  };
  const focus = (event: React.FocusEvent<SVGGElement>) => {
    if (event.currentTarget.matches(":focus-visible")) setFocused(event.currentTarget.dataset.id!);
  };
  const blur = () => setFocused(null);
  const onPick = React.useCallback((event: React.MouseEvent<SVGGElement>) => {
    const id = event.currentTarget.dataset.id!;
    if (pointer.current === "touch") setHover(null);
    const href = byId.get(id)?.href;
    if ((event.metaKey || event.ctrlKey) && href) return void window.open(withBasePath(href), "_blank", "noopener");
    onSelect(id);
  }, [byId, onSelect, setHover]);
  const zoom = (event: React.MouseEvent<SVGGElement>) => {
    if (!event.metaKey && !event.ctrlKey) onZoom?.(event.currentTarget.dataset.id!);
  };
  const keyDown = (event: React.KeyboardEvent<SVGGElement>) => {
    const id = event.currentTarget.dataset.id!;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      (onZoom ?? onSelect)(id);
    } else if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      const next = nearestRegion(regions, id, directions[event.key]);
      if (next) document.getElementById(idBase + "-" + next)?.focus();
    }
  };
  return <g data-layer="base">
      {ordered.map(row => {
        const { id } = row; const pressed = id === active;
        const token = row.featured ? GEO_TOKENS.featured : GEO_TOKENS.base;
        return <g key={id} id={idBase + "-" + id} data-region-id={id} data-focus-state={pressed || undefined} data-selected={pressed || undefined} data-id={id}
          role="button" tabIndex={tab === row ? 0 : -1} aria-pressed={pressed} aria-label={onZoom ? "Zoom into "+row.label : row.label} cursor="pointer"
          onPointerDown={down} onPointerEnter={onHover} onPointerLeave={leave} onMouseLeave={leave}
          onFocus={focus} onBlur={blur} onClick={onPick} onDoubleClick={zoom} onKeyDown={keyDown}><path d={row.d} {...token} style={{ ...token, filter: "none", transition: "fill 120ms, stroke 120ms" }}
            fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />{row.hit ? <circle cx={row.x} cy={row.y} r={row.hit} fill="transparent" /> : null}</g>; })}</g>;
});

export function GeoMap({ svgRef, viewBoxOverride, className, kind, idBase, label, viewBox, regions, selected, onSelect, onZoom, labels = true }: GeoMapProps) {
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
  const labelLayer = React.useMemo(() => (<g data-layer="labels" pointerEvents="none" aria-hidden="true">{labels && kind !== "county" && regions.map(row => {
        if (kind === "state" && /^(CT|DE|DC|MA|MD|NH|NJ|RI|VT|HI)$/.test(row.id)) return null;
        return <text key={row.id} x={row.x} y={row.y} {...GEO_TOKENS.label} fill={active === row.id ? "#FFFFFF" : GEO_TOKENS.label.fill}
          fontSize={kind === "state" ? 11 : 13} textAnchor="middle" dominantBaseline="central" paintOrder="stroke">{row.short ?? row.label}</text>; })}</g>), [labels, kind, regions, active]);
  const clear = () => React.startTransition(() => setHover(null)); const overlay = (layer: "hover" | "selected" | "focus", id: string | null) => {
    const row = id ? byId.get(id) : undefined; const token = GEO_TOKENS[layer];
    return <g data-layer={layer} pointerEvents="none" aria-hidden="true">
      {row && <path data-region-id={id} className={layer === "selected" ? "geo-sel" : "geo-" + layer} aria-hidden="true" pointerEvents="none" d={row.d} fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        {...token} />}</g>; };
  return <svg ref={svgRef} data-hovered={hot ? true : undefined} data-geo={kind} viewBox={viewBoxOverride ?? viewBox} role="group" aria-label={label + ". Arrow keys move between regions."}
    className={className ?? "block w-full h-auto overflow-visible"} style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
    onPointerLeave={clear} onMouseLeave={clear} onPointerCancel={clear} onTouchStart={clear}>
    <BaseLayer {...{ ordered, regions, byId, active, tab, idBase, onSelect, onZoom, setHover, setFocused }} />
    {overlay("hover", hot)}
    {overlay("selected", active)}
    {overlay("focus", focused)}
    {labelLayer}
  </svg>;
}
