"use client";
import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, type ReactNode } from "react";
import { GeoMap } from "@/components/GeoMap";
import { Button } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import type { ShapeMap, StateRow } from "@/components/tv/client/StatesMap";
import { useDistricts } from "@/lib/hooks";
import { seatCounts } from "@/lib/region";
import { zoomReducer, type ZoomState, type Action } from "@/lib/map/zoomState";
import { readStateParam, writeStateParam } from "@/lib/map/urlState";
import { bboxOfPath, fitBox, parseViewBox } from "@/lib/map/viewbox";
import { reducedMotion, useViewBoxTween } from "@/lib/map/useViewBoxTween";
import { StatePanel, DistrictPanel } from "./StatePanel";

export function skipHeadingReveal(active: { matches: (selector: string) => boolean; closest: (selector: string) => unknown } | null): boolean {
  return !!active && active.matches(":focus-visible") && !!active.closest("[data-geo]");
}

export function useZoom(id: string, rows: StateRow[], map: ShapeMap, initial: string | null = null) {
  const [state, setState] = useState<ZoomState>({ phase: "us" });
  const [selected, setSelected] = useState(initial);
  const svg = useRef<SVGSVGElement>(null);
  const restore = useRef<string | null>(null);
  const dispatch = useCallback((action: Action) => setState((prev) => zoomReducer(prev, action)), []);
  const zoom = useCallback(
    (code: string, district?: string | null, { snap = false, focusPanel = !snap }: { snap?: boolean; focusPanel?: boolean } = {}) => {
      if (!rows.some((row) => row.code === code)) return;
      setSelected(code);
      restore.current = focusPanel ? code : null;
      dispatch({
        type: "ZOOM",
        code,
        reduced: snap || reducedMotion(),
        district: district === undefined ? (seatCounts[code] === 1 ? "00" : "01") : district,
      });
    },
    [rows, dispatch],
  );
  const phase = state.phase;
  const code = phase === "us" ? null : state.code;
  const district = phase === "state" || phase === "zoomingIn" ? state.district : null;
  const back = useCallback(() => {
    restore.current = code;
    dispatch({ type: "BACK", reduced: reducedMotion() });
  }, [code, dispatch]);
  useEffect(() => {
    if (!code) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && event.target === document.body) back();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [back, code]);
  const pick = (next: string) => {
    dispatch({ type: "PICK_DISTRICT", id: next });
    if (skipHeadingReveal(document.activeElement)) return;
    document.getElementById(id + "-heading")?.scrollIntoView({ block: "nearest" });
  };
  const initialized = useRef(false);
  useLayoutEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const target = readStateParam(location.search);
    if (target) zoom(target, new URLSearchParams(location.search).get("district") ?? undefined, { snap: true });
  }, [zoom]);
  useEffect(() => {
    if (phase === "state" && code) {
      writeStateParam(code, district);
    } else if (phase === "us" && restore.current) {
      writeStateParam(null, null);
      document.getElementById(id + "-" + restore.current)?.focus({ preventScroll: true });
      restore.current = null;
    }
  }, [phase, code, district, id]);
  useEffect(() => {
    if (phase !== "state" || !restore.current) return;
    const heading = document.getElementById(id + "-heading");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [phase, code, id]);
  const base = {
    ...map,
    kind: "state" as const,
    label: "United States",
    idBase: id,
    svgRef: svg,
    selected,
    onSelect: zoom,
    onZoom: zoom,
    labels: phase === "us",
    className: "zm-base block w-full h-auto",
  };
  return { id, rows, map, phase, selected, code, zoom, pick, district, back, dispatch, base, svg };
}

type Props = { model: ReturnType<typeof useZoom>; children: ReactNode; panel?: ReactNode; local?: boolean; aside?: ReactNode };
export function ZoomMap({ model, children, panel, local, aside }: Props) {
  const { id, rows, map, phase, selected, code, zoom, pick, district, back, dispatch, svg } = model;
  const row = rows.find((item) => item.code === selected);
  const arrived = phase === "state";
  const target = useMemo(() => {
    const full = parseViewBox(map.viewBox);
    const region = map.regions.find((item) => item.id === code);
    if (!region || phase === "zoomingOut") return full;
    return fitBox(bboxOfPath(region.d), full.w / full.h, 0.12, full.w * 0.06);
  }, [map, phase, code]);
  const done = useCallback(() => {
    if (phase === "zoomingIn") dispatch({ type: "ARRIVED" });
    if (phase === "zoomingOut") dispatch({ type: "DONE_OUT" });
  }, [dispatch, phase]);
  useViewBoxTween(svg, target, done, arrived ? 0 : 400);
  const remote = useDistricts(!local && phase !== "zoomingOut" ? code : null, district);
  const show = arrived && !!(local || remote.map);
  const [base, detail] = Array.isArray(children) ? children : [children];
  return (
    <div
      className="zm grid gap-6 mt-6 lg:grid-cols-2 items-start"
      data-zoom={phase}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && code) {
          event.preventDefault();
          back();
        }
      }}
    >
      <div className="min-w-0 lg:sticky lg:top-[84px] space-y-4">
        <SelectMenu
          label="State"
          value={selected ?? ""}
          onChange={(code) => zoom(code)}
          options={[
            ...(!selected ? [{ value: "", label: "Choose a state" }] : []),
            ...rows
              .map(({ code, name }) => ({ value: code, label: name }))
              .sort((a, b) => a.label.localeCompare(b.label)),
          ]}
        />
        <div key={arrived ? code : "us"} className="pane-in map-panel p-4">
          {arrived && row ? (
            <StatePanel row={row} id={id} back={back}>
              {local ? panel : <DistrictPanel {...remote} district={district} profiles={row.covered} />}
            </StatePanel>
          ) : row ? (
            <div className="space-y-3">
              <h2>{row.name}</h2>
              <p>
                Federal records · {row.houseDistricts} U.S. House{" "}
                {row.houseDistricts === 1 ? "district" : "districts"}
              </p>
              <div className="space-y-3">
                <Button variant="primary" fullWidth onClick={() => zoom(row.code)}>
                  Zoom into {row.name}
                </Button>
                <Button variant="secondary" fullWidth href={row.href}>Open full {row.name} page</Button>
              </div>
            </div>
          ) : (
            <p>Choose a state to explore its U.S. House districts.</p>
          )}
        </div>
        {aside}
        <span className="sr" aria-live="polite">
          {arrived ? "Zoomed into " + row?.name : phase === "us" ? "Showing all 50 states" : ""}
        </span>
      </div>
      <div className="zm-stage min-w-0" data-detail={show || undefined}>
        <div inert={show}>{base}</div>
        {show && (
          <div key={code} data-layer="districts">
            {local
              ? detail
              : remote.map && (
                  <GeoMap
                    {...remote.map}
                    kind="district"
                    label={row?.name + " congressional districts"}
                    idBase={id + "-district"}
                    selected={district}
                    onSelect={pick}
                  />
                )}
          </div>
        )}
      </div>
    </div>
  );
}
