import React from "react";
import { CALLOUT_POSTALS } from "@/lib/geo/state-labels";
import { US_MAP_VIEW, US_STATE_SHAPES, type UsStateShape } from "@/lib/geo/us-states";

export type GeoState = { code: string; name: string; href: string; houseDistricts?: number; covered: boolean };

const HIT_RADIUS: Record<string, number> = { MA: 12, MD: 12, NH: 12, NJ: 12, VT: 13, CT: 13, DE: 15, RI: 15, DC: 15 };
const NO_LABEL = new Set([...CALLOUT_POSTALS, "MD", "HI"]);

const ORDER = [...US_STATE_SHAPES].sort((a, b) => Number(a.postal in HIT_RADIUS) - Number(b.postal in HIT_RADIUS));

function stateLabel(row: GeoState, zoomable: boolean): string {
  if (row.covered) return zoomable ? `${row.name}: full ballot guide. Zoom in` : `${row.name}: full ballot guide. Open the state page`;
  return zoomable ? `${row.name}: U.S. House districts. Zoom in` : `${row.name}: members of Congress and FEC filings. Open the state page`;
}

function Shape({ shape, row, zoomable, tabbable, idBase }: { shape: UsStateShape; row: GeoState; zoomable: boolean; tabbable: boolean; idBase: string }) {
  const zoom = zoomable;
  const hit = HIT_RADIUS[shape.postal];
  return (
    <a
      id={`${idBase}-${shape.postal}`}
      href={row.href}
      className={`geo-s cursor-pointer${row.covered ? " live" : ""}`}
      data-code={shape.postal}
      data-x={shape.x}
      data-y={shape.y}
      data-zoom={zoom ? "" : undefined}
      role={zoom ? "button" : undefined}
      tabIndex={tabbable ? 0 : -1}
      aria-label={stateLabel(row, zoomable)}
    >
      <path className="geo-p" d={shape.d} />
      {hit ? <circle className="[fill:transparent]" cx={shape.x} cy={shape.y} r={hit} /> : null}
    </a>
  );
}

export function UsGeoMap({ states, zoomable = false, idBase, label }: { states: GeoState[]; zoomable?: boolean; idBase: string; label: string }) {
  const byCode = new Map(states.map((row) => [row.code, row]));
  const start = states.find((row) => row.covered)?.code ?? states[0]?.code;
  return (
    <svg className="geo block w-full h-auto [overflow:visible]" viewBox={`0 0 ${US_MAP_VIEW.width} ${US_MAP_VIEW.height}`} role="group" aria-label={`${label} Arrow keys move between states.`}>
      <g className="geo-g">
        {ORDER.map((shape) => {
          const row = byCode.get(shape.postal);
          return row ? <Shape key={shape.postal} shape={shape} row={row} zoomable={zoomable} tabbable={shape.postal === start} idBase={idBase} /> : null;
        })}
        <g className="geo-ovl" aria-hidden="true" />
        <g className="geo-ls" aria-hidden="true">
          {ORDER.filter((shape) => byCode.has(shape.postal) && !NO_LABEL.has(shape.postal)).map((shape) => (
            <text key={shape.postal} className={`geo-l fill-(--map-label) [font:700_14px/1_var(--sans)] [text-anchor:middle] [dominant-baseline:central] [pointer-events:none] [transition:opacity_.3s] ${byCode.get(shape.postal)?.covered ? "live" : ""}`} x={shape.x} y={shape.y}>
              {shape.postal}
            </text>
          ))}
        </g>
      </g>
    </svg>
  );
}
