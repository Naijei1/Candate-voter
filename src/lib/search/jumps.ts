import { statePath } from "@/lib/model"; import { PRIMARY, type StateConfig } from "@/lib/client-core";
export type Jump = { t: string; h: string; s?: string; g: string };
export function quickJumps(state: Pick<StateConfig, "name" | "slug">): Jump[] {
  return [
    { t: "Candidates", h: "/candidates", s: "People on the ballot", g: "Jump to" },
    { t: "Who holds office now", h: "/officeholders", s: "Offices and members", g: "Jump to" },
    { t: `All ${state.name} races`, h: statePath(state), s: "Full ballot guide", g: "Jump to" },
    ...PRIMARY.map((item) => ({ t: item.label, h: item.href, g: "Jump to" })),
    { t: "Where our facts come from", h: "/sources", g: "Jump to" },
  ];
}
