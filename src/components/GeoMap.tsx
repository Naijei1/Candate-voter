"use client";
import React, { useRef, useState } from "react";
import { normalizeRegionId, regionState, type GeoRegion, type RegionKind } from "@/lib/region";

export const GEO_TOKENS = {
  base: { fill: "#171E2E", stroke: "#2A364F", strokeWidth: 0.9 },
  featured: { fill: "#1E2B45", stroke: "#3D5584", strokeWidth: 1 },
  hover: { fill: "#243456", stroke: "#6B8CE0", strokeWidth: 1.3 },
  selected: { fill: "#3C5AA6", stroke: "#9BB6F7", strokeWidth: 1.8 },
  focus: { fill: "none", stroke: "#9BB6F7", strokeWidth: 2.4 },
  label: { fill: "#C9D4EE", stroke: "#0E1320", strokeWidth: 3 },
};
export type GeoMapProps = {
  kind: RegionKind;
  idBase: string;
  label: string;
  viewBox: string;
  regions: GeoRegion[];
  selected: string | null;
  onSelect: (id: string) => void;
  onZoom?: (id: string) => void;
  labels?: boolean;
};
const directions: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]
};
export function nearestRegion(regions: GeoRegion[], id: string, [dx, dy]: [number, number]) {
  const origin = regions.find(row => row.id === id);
  if (!origin) return;
  let best = Infinity;
  let next: string | undefined;
  for (const row of regions) {
    const vx = row.x - origin.x;
    const vy = row.y - origin.y;
    const along = vx * dx + vy * dy;
    if (along <= 0) continue;
    const score = (vx * vx + vy * vy) / along;
    if (score < best) {
      best = score;
      next = row.id;
    }
  }
  return next;
}
export function GeoMap({ kind, idBase, label, viewBox, regions, selected, onSelect, onZoom, labels = true }: GeoMapProps) {
  const [hover, setHover] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const pointer = useRef("");
  const postal = kind === "district" && regions.length ? regionState(regions[0].id) : undefined;
  const active = normalizeRegionId(kind, selected, postal);
  const tab = regions.find(row => row.id === active) ?? regions.find(row => row.featured) ?? regions[0];
  const clear = () => setHover(null);
  const overlay = (layer: "hover" | "selected" | "focus", id: string | null) => {
    const row = regions.find(item => item.id === id);
    const token = GEO_TOKENS[layer];
    return <g data-layer={layer} pointerEvents="none" aria-hidden="true">
      {row && <path data-region-id={id} d={row.d} fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        {...token} style={{ ...token, filter: "none" }} />}
    </g>;
  };
  return <svg data-geo={kind} viewBox={viewBox} role="group" aria-label={label + ". Arrow keys move between regions."}
    className="block w-full h-auto overflow-visible" style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
    onPointerLeave={clear} onMouseLeave={clear} onPointerCancel={clear} onTouchStart={clear}>
    <g data-layer="base">
      {[...regions].sort((left, right) => Number(!!left.hit) - Number(!!right.hit)).map(row => {
        const { id } = row;
        const pressed = id === active;
        const hot = hover === id && !pressed;
        const token = row.featured ? GEO_TOKENS.featured : GEO_TOKENS.base;
        const leave = () => setHover(previous => previous === id ? null : previous);
        return <g key={id} id={idBase + "-" + id} data-region-id={id} data-selected={pressed || undefined} data-hovered={hot || undefined}
          role="button" tabIndex={tab === row ? 0 : -1} aria-pressed={pressed} aria-label={row.label} cursor="pointer"
          onPointerDown={event => { pointer.current = event.pointerType; }}
          onPointerEnter={event => { if (event.pointerType !== "touch") setHover(id); }}
          onPointerLeave={leave} onMouseLeave={leave}
          onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setFocused(id); }}
          onBlur={() => setFocused(null)}
          onClick={event => {
            if (pointer.current === "touch") clear();
            if ((event.metaKey || event.ctrlKey) && row.href) return void window.open(row.href, "_blank", "noopener");
            onSelect(id);
          }}
          onDoubleClick={event => { if (!event.metaKey && !event.ctrlKey) onZoom?.(id); }}
          onKeyDown={event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelect(id);
            } else if (Object.hasOwn(directions, event.key)) {
              event.preventDefault();
              const next = nearestRegion(regions, id, directions[event.key]);
              if (next) document.getElementById(idBase + "-" + next)?.focus();
            }
          }}>
          <path d={row.d} {...token} style={{ ...token, filter: "none", transition: "fill 120ms, stroke 120ms" }}
            fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {row.hit ? <circle cx={row.x} cy={row.y} r={row.hit} fill="transparent" /> : null}
        </g>;
      })}
    </g>
    {overlay("hover", hover === active ? null : hover)}
    {overlay("selected", active)}
    {overlay("focus", focused)}
    <g data-layer="labels" pointerEvents="none" aria-hidden="true">
      {labels && kind !== "county" && regions.map(row => {
        if (kind === "state" && /^(CT|DE|DC|MA|MD|NH|NJ|RI|VT|HI)$/.test(row.id)) return null;
        return <text key={row.id} x={row.x} y={row.y} {...GEO_TOKENS.label} fill={active === row.id ? "#FFFFFF" : GEO_TOKENS.label.fill}
          fontSize={kind === "state" ? 11 : 13} textAnchor="middle" dominantBaseline="central" paintOrder="stroke">
          {row.short ?? row.label}
        </text>;
      })}
    </g>
  </svg>;
}
