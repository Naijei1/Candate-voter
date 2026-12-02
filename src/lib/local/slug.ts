/** URL piece for a county name, e.g. "McCracken" → "mccracken". Kept apart from the office inventory so client code stays small. */
export function countySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
