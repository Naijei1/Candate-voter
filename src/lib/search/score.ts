import { lastName, type IndexEntry } from "../model";

function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function titleWords(title: string): string[] {
  return title.split(/[\s,.()"-]+/).filter(Boolean);
}

function scoreEntry(entry: IndexEntry, query: string): number {
  const q = fold(query.trim());
  if (!q) return 0;
  const title = fold(entry.t);
  const subtitle = fold(entry.s);
  if (title.startsWith(q)) return 4;
  const wordsInTitle = titleWords(title);
  if (wordsInTitle.some((word) => word.startsWith(q))) return 3;
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length > 1 && words.every((word) => wordsInTitle.some((part) => part.startsWith(word)))) return 3;
  if (title.includes(q)) return 2;
  if (subtitle.includes(q)) return 1;
  if (words.length > 1 && words.every((word) => `${title} ${subtitle}`.includes(word))) return 1;
  if ((entry.g === "Officials" || entry.g === "Candidates") && words.length > 0) {
    const surname = fold(lastName(entry.t));
    if (surname && words.at(-1) === surname) return 1;
  }
  return 0;
}

export function searchIndex(entries: readonly IndexEntry[], query: string, limit = 20): IndexEntry[] {
  return entries
    .map((entry) => [entry, scoreEntry(entry, query)] as const)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([entry]) => entry);
}
