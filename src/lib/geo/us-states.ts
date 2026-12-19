import shapes from "../../data/us-states.json";

export const US_MAP_VIEW = { width: 960, height: 600 } as const;
export type UsStateShape = { postal: string; x: number; y: number; d: string };
export const US_STATE_SHAPES: readonly UsStateShape[] = shapes;
export const US_POSTALS: ReadonlySet<string> = new Set(shapes.map(shape => shape.postal));
