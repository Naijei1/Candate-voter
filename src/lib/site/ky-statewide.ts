import records from "../../data/ky-statewide.json";
import { portraitFor } from "./stances";

export type StatewideSource = { name: string; url: string };

export type StatewideOfficial = { id: string; office: string; name: string; party: "Republican Party" | "Democratic Party"; term: string; note: string | null; officialSite: string; photo: { src: string; credit: string; sourceUrl: string; license: string } | null; sources: StatewideSource[]; };

export const KY_SENATORS = records.senators as readonly StatewideOfficial[];
export const KY_CONSTITUTIONAL_OFFICERS = records.officers.map(row => ({ ...row, photo: portraitFor(row.id) })) as readonly StatewideOfficial[];
export function kyStatewide(): { senators: readonly StatewideOfficial[]; officers: readonly StatewideOfficial[] } { return { senators: KY_SENATORS, officers: KY_CONSTITUTIONAL_OFFICERS }; }
