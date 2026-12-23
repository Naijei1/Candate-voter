function fold(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
export function seatMatches(label: string, district: number, query: string): boolean {
  const text = fold(label);
  return fold(query).split(" ").filter(Boolean)
    .every((word) => /^\d+$/.test(word) ? Number(word) === district : text.includes(word));
}
