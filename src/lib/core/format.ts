export function raceTitle(raceId: string): string {
  if (raceId.includes("-senate-")) return "U.S. Senate";
  const district = raceId.slice(-2);
  return district === "00" ? "U.S. House At-Large" : `U.S. House District ${Number(district)}`;
}

export function money(value: number | null): string {
  if (value == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

const WHOLE_DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function shortMoney(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 999_500) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} million`;
  if (abs >= 1_000) return WHOLE_DOLLARS.format(Math.round(value / 1_000) * 1_000);
  return WHOLE_DOLLARS.format(value);
}

export function pct(ratio: number): string {
  return new Intl.NumberFormat("en-US", { style: "percent" }).format(ratio);
}

export function shortDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function parseMoney(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}
