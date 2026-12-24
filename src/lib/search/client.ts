import { withBasePath } from "../client-core";
import type { IndexEntry } from "../model";

let pending: Promise<IndexEntry[]> | undefined;
export function loadIndex() {
  return (pending ??= fetch(withBasePath("/api/search-index"))
    .then(async (response) => {
      if (!response.ok) throw Error("Search unavailable");
      const rows: IndexEntry[] = await response.json();
      if (!Array.isArray(rows)) throw Error("Invalid index");
      return rows;
    })
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}

export function groupResults(rows: IndexEntry[], limitPerGroup = 4) {
  const groups = ["States", "Officials", "Races", "Candidates", "Pages"];
  return groups
    .map((label) => ({
      label,
      rows: rows
        .filter(
          (row) =>
            label === (row.g === "Pages" && row.h.startsWith("/states/") ? "States" : row.g === "Committees" ? "Pages" : row.g),
        )
        .slice(0, limitPerGroup),
    }))
    .filter((group) => group.rows.length);
}
export function searchAll(q: string): IndexEntry {
  return { g: "Pages", t: `Search all results for “${q}”`, h: "/search?q=" + encodeURIComponent(q), s: "" };
}
export function optionsFor(rows: IndexEntry[], q: string) {
  return [...groupResults(rows).flatMap((group) => group.rows), searchAll(q)];
}
