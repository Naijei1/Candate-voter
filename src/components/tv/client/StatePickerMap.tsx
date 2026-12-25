"use client";
import { useCallback, useMemo, useState } from "react";
import { GEO_TOKENS, GeoMap } from "@/components/GeoMap";
import { Button, Chip, NavigationLink as Link } from "@/components/ui";
import { DESTINATIONS, actionLabel, stateHref, type StateDestination } from "@/lib/stateDestinations";
import type { GeoRegion } from "@/lib/region";

export type ShapeMap = { regions: GeoRegion[]; viewBox: string };
type PickerView = { to: StateDestination; eligibleStates?: string[] };
type Common = { id: string; label: string; map: ShapeMap; compact?: boolean };
type Navigate = Common & { mode: "navigate"; views: PickerView[] };
type Select = Common & {
  mode: "select";
  selected: string | null;
  onSelect: (code: string | null) => void;
  action: string;
  eligibleStates?: string[];
  noneLabel?: string;
};
export type StatePickerMapProps = Navigate | Select;

function asSet(codes?: string[]) {
  return codes ? new Set(codes) : undefined;
}

export function SmallStatePills({ regions, selected, eligibleStates, hrefFor, onPick }: {
  regions: GeoRegion[]; selected?: string | null; eligibleStates?: string[]; hrefFor?: (id: string) => string; onPick?: (id: string) => void;
}) {
  const allow = asSet(eligibleStates);
  const pills = regions.filter(row => row.hit && (!allow || allow.has(row.id))).slice().sort((a, b) => a.id.localeCompare(b.id));
  if (!pills.length) return null;
  return <div className="ui-chips spm-pills" role="group" aria-label="Small states">
    {pills.map(row => hrefFor
      ? <Chip key={row.id} href={hrefFor(row.id)} active={selected === row.id}>{row.label}</Chip>
      : <Chip key={row.id} active={selected === row.id} onClick={() => onPick?.(row.id)}>{row.label}</Chip>)}
  </div>;
}

export function StatePickerMap(props: StatePickerMapProps) {
  const { id, label, map, compact } = props;
  const views = props.mode === "navigate" ? props.views : [{ to: "senate" as const, eligibleStates: props.eligibleStates }];
  const [index, setIndex] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const view = views[Math.min(index, views.length - 1)] ?? views[0];
  const dest = DESTINATIONS[props.mode === "navigate" ? view.to : "senate"];
  const action = props.mode === "select" ? props.action : DESTINATIONS[view.to].action;
  const none = props.mode === "select" ? (props.noneLabel ?? dest.none) : DESTINATIONS[view.to].none;
  const eligibleCodes = props.mode === "navigate" ? view.eligibleStates : props.eligibleStates;
  const eligible = useMemo(() => asSet(eligibleCodes), [eligibleCodes]);
  const disabled = useMemo(() => eligible ? new Set(map.regions.filter(row => !eligible.has(row.id)).map(row => row.id)) : undefined, [eligible, map.regions]);
  const hrefFor = useCallback((code: string) => stateHref(view.to, code), [view.to]);
  const describe = useCallback((row: GeoRegion) => disabled?.has(row.id) && none ? `${row.label}, ${none}` : `${row.label}, ${action}`, [action, disabled, none]);
  const byId = useMemo(() => new Map(map.regions.map(row => [row.id, row])), [map.regions]);
  const selected = props.mode === "select" ? props.selected : preview;
  const shown = active ?? preview ?? (props.mode === "select" ? null : selected);
  const row = shown ? byId.get(shown) : undefined;
  const blocked = !!(row && disabled?.has(row.id));
  const inspect = useCallback((code: string) => {
    setPreview(code);
    const name = byId.get(code)?.label ?? code;
    setNote(disabled?.has(code) && none ? `${name}, ${none}` : name);
  }, [byId, disabled, none]);
  const choose = useCallback((code: string) => {
    if (disabled?.has(code)) { inspect(code); return; }
    if (props.mode === "select") {
      props.onSelect(code);
      setPreview(null);
      setNote(byId.get(code)?.label ?? code);
    }
  }, [byId, disabled, inspect, props]);
  const reset = useCallback(() => {
    if (props.mode !== "select") return;
    props.onSelect(null);
    setPreview(null);
    setNote("All states");
  }, [props]);
  const pickView = (next: number) => {
    setIndex(next);
    setPreview(null);
    setActive(null);
  };
  const selectedName = props.mode === "select" && props.selected ? (byId.get(props.selected)?.label ?? props.selected) : null;
  return <div className="spm" id={id} data-compact={compact || undefined}>
    {views.length > 1 ? <div className="spm-views" role="group" aria-label="Map view">
      {views.map((item, i) => <Button key={item.to} type="button" variant={i === index ? "primary" : "secondary"} aria-pressed={i === index} onClick={() => pickView(i)}>{DESTINATIONS[item.to].tab}</Button>)}
    </div> : null}
    <div className="spm-bar">
      {row ? <>
        <b>{row.label}</b>
        {blocked && none ? <span>{none}</span>
          : props.mode === "navigate" && preview === row.id && !active
            ? <Link className="ui-btn ui-btn--primary tap" href={hrefFor(row.id)} prefetch={false}>{actionLabel(action)}</Link>
            : <span>Click or press Enter to {action}</span>}
      </> : selectedName ? <>
        <Chip active>{selectedName}</Chip>
        <Button type="button" variant="secondary" onClick={reset}>All states</Button>
      </> : <span>Choose a state to {action}</span>}
    </div>
    <GeoMap kind="state" idBase={id} label={label} viewBox={map.viewBox} regions={map.regions} selected={selected} onSelect={choose}
      hrefFor={props.mode === "navigate" ? hrefFor : undefined} disabled={disabled} highlight={!!eligible} describe={describe} onActive={setActive} onInspect={inspect} />
    <SmallStatePills regions={map.regions} selected={selected} eligibleStates={eligibleCodes} hrefFor={props.mode === "navigate" ? hrefFor : undefined} onPick={props.mode === "select" ? choose : undefined} />
    {eligible ? <div className="geo-key"><ul role="list" aria-label="Map key">
      <li><i aria-hidden="true" style={{ background: GEO_TOKENS.eligible.fill, borderColor: GEO_TOKENS.eligible.stroke }} />{dest.eligible ?? "U.S. Senate race in 2026"}</li>
      <li><i aria-hidden="true" style={{ background: GEO_TOKENS.off.fill, borderColor: GEO_TOKENS.off.stroke }} />{none ?? "No U.S. Senate race in 2026"}</li>
    </ul></div> : null}
    <p className="sr" role="status">{note}</p>
  </div>;
}
