import { PRIMARY } from "@/lib/client-core";
export type Jump = { t: string; h: string; s?: string; g: string };
export function quickJumps(): Jump[] {
  return [
    { t: "Candidates", h: "/candidates", s: "People on the ballot", g: "Jump to" },
    { t: "Who holds office now", h: "/officeholders", s: "Offices and members", g: "Jump to" },
    { t: "Races in all 50 states", h: "/states", s: "Pick your state", g: "Jump to" },
    ...PRIMARY.map((item) => ({ t: item.label, h: item.href, g: "Jump to" })),
    { t: "Where our facts come from", h: "/sources", g: "Jump to" },
  ];
}
