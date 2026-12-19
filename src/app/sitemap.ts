import type { MetadataRoute } from "next";
import { PRODUCTION_ORIGIN } from "@/lib/api/http";
import { normalizeBasePath } from "@/lib/base-path";
import { kyBallotSeed } from "@/lib/site/ky";
import { stateMap } from "@/lib/geo/index";
import { countySlug } from "@/lib/local/slug";
import { enabledStates, statePath } from "@/lib/states";

export default function sitemap(): MetadataRoute.Sitemap {
  const prefix = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
  const { races, candidates } = kyBallotSeed();
  const paths = [
    "/", "/accessibility", "/affects-me", "/ask", "/ballot", "/candidates", "/compare", "/contact", "/races", "/search", "/videos",
    "/finance", "/history", "/local", "/news", "/officeholders", "/privacy", "/sources", "/states", ...enabledStates().map(statePath), ...enabledStates().map((state) => `${statePath(state)}/local-governments`), "/terms",
    ...races.flatMap(({ raceId }) => [`/races/${raceId}`, `/races/${raceId}/compare`]),
    ...candidates.map(({ candidateId }) => `/candidates/${candidateId}`),
    ...stateMap().counties.map((county) => `/local/${countySlug(county.name)}`),
  ];
  return [...new Set(paths)].map((path) => ({ url: `${PRODUCTION_ORIGIN}${prefix}${path}` }));
}
