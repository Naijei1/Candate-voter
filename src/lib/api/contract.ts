import { type FORM2_SCOPE, type HouseCoverageRow, type PublicCandidate } from "../data/model";
import { type PlaceSelection } from "../place/selection";
import { type Filing, type IngestWatermark, type Race } from "../types";
const RESOURCE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export function isResourceId(value: string): boolean { return RESOURCE_ID.test(value); }
export const API_VERSION = 1; type Versioned<T> = T & { version: typeof API_VERSION };
type Coverage = { scope: typeof FORM2_SCOPE; filingsSoFarOnly: true; scopeNote: string; refreshedAt: string | null; house: HouseCoverageRow[]; };
export type RaceListResponse = Versioned<{ cycles: number[]; races: Race[]; nextCursor: string | null; refreshedAt: string | null; coverage: Coverage; }>;
export type RaceResponse = Versioned<{ race: Race; candidates: PublicCandidate[]; refreshedAt: string | null; coverage: Coverage }>;
export type CandidateResponse = Versioned<{ candidate: PublicCandidate; race: Race | null }>; export type FilingsResponse = Versioned<{ candidate: PublicCandidate; filings: Filing[] }>;
export type FreshnessResponse = Versioned<Omit<Coverage, "house"> & { watermark: IngestWatermark | null }>;
export type ZipLookupResponse = Versioned<{ zip: string; year: number; state: string | null; districts: { district: string; raceId: string }[]; senateRaceId: string | null; raceIds: string[]; races: Race[]; }>;
export type Preferences = { geography: PlaceSelection | null; issues: string[] | null };
export function versioned<T extends object>(body: T): Versioned<T> { return { ...body, version: API_VERSION }; }
