export type NavKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End";
export type Axis = "vertical" | "horizontal";

export function moveIndex(key: string, current: number, count: number, axis: Axis = "vertical", disabled: boolean[] = []): number | null {
  if (count <= 0) return null;
  const prev = axis === "vertical" ? "ArrowUp" : "ArrowLeft";
  const next = axis === "vertical" ? "ArrowDown" : "ArrowRight";
  const step = (from: number, dir: 1 | -1) => {
    for (let i = 1; i <= count; i++) {
      const at = (((from + dir * i) % count) + count) % count;
      if (!disabled[at]) return at;
    }
    return null;
  };
  if (key === next) return step(current < 0 ? -1 : current, 1);
  if (key === prev) return step(current < 0 ? 0 : current, -1);
  if (key === "Home") return step(-1, 1);
  if (key === "End") return step(0, -1);
  return null;
}

export function typeahead(labels: string[], query: string, from: number): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const n = labels.length;
  for (let i = 1; i <= n; i++) {
    const at = (from + i) % n;
    if (labels[at].toLowerCase().startsWith(q)) return at;
  }
  return null;
}

export type OpenState = { open: boolean; active: number };
export type OpenAction = { type: "open"; active: number } | { type: "close" } | { type: "toggle"; active: number } | { type: "move"; active: number };

export function openReducer(state: OpenState, action: OpenAction): OpenState {
  if (action.type === "open") return { open: true, active: action.active };
  if (action.type === "close") return { open: false, active: -1 };
  if (action.type === "toggle") return state.open ? { open: false, active: -1 } : { open: true, active: action.active };
  return state.open ? { ...state, active: action.active } : state;
}

export function isOutside(target: Node | null, ...roots: Array<Node | null>): boolean {
  return !!target && roots.every((root) => !root || !root.contains(target));
}
