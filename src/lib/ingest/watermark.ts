export function nextWatermark(input: {
  current: string | null;
  timestamps: string[];
  pageIsFull: boolean;
}): string | null {
  if (input.timestamps.length === 0) return input.current;

  const sorted = [...input.timestamps].sort((a, b) => a.localeCompare(b));
  const max = sorted[sorted.length - 1] ?? null;
  if (!max) return input.current;
  if (!input.pageIsFull) return later(input.current, max);

  let belowMax: string | null = null;
  for (const timestamp of sorted) {
    if (timestamp < max) belowMax = timestamp;
  }
  if (!belowMax) return input.current;
  return later(input.current, belowMax);
}

function later(current: string | null, candidate: string): string {
  if (current == null || candidate > current) return candidate;
  return current;
}

export function notBefore(
  floor: string | null,
  candidate: string | null,
): string | null {
  if (candidate == null) return floor;
  return later(floor, candidate);
}
