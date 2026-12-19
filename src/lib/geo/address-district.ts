"use server";

const COORDINATES = "https://geocoding.geo.census.gov/geocoder/geographies/coordinates";

export async function districtFromPoint(input: {
  latitude: number;
  longitude: number;
}): Promise<{ ok: true; district: string } | { ok: false; message: string }> {
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    return { ok: false, message: "Location was not available." };
  }
  const url = new URL(COORDINATES);
  url.searchParams.set("x", String(input.longitude));
  url.searchParams.set("y", String(input.latitude));
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("vintage", "Current_Current");
  url.searchParams.set("layers", "54");
  url.searchParams.set("format", "json");
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!response.ok) return { ok: false, message: "Location could not be matched. It was not saved." };
    const body = (await response.json()) as {
      result?: { geographies?: Record<string, Array<{ CD120?: string; STATE?: string }>> };
    };
    const layers = body.result?.geographies ?? {};
    let district = "";
    let state = "";
    for (const [name, rows] of Object.entries(layers)) {
      if (!/congressional district/i.test(name) || !Array.isArray(rows)) continue;
      const row = rows[0];
      if (row?.CD120 && /^\d{2}$/.test(row.CD120)) district = row.CD120;
      if (row?.STATE) state = row.STATE;
    }
    if (state && state !== "21") return { ok: false, message: "That location is outside Kentucky." };
    if (!district) return { ok: false, message: "Location could not be matched. It was not saved." };
    return { ok: true, district };
  } catch {
    return { ok: false, message: "Location could not be matched. It was not saved." };
  }
}
