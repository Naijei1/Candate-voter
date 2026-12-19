import { normalizeZip } from "../lookup/zip-view";
import { queryFields, queryYear } from "./query";


export type ZipLookupQuery = {
  zip: string;
  year: number;
};

export type ZipQueryResult =
  | { ok: true; query: ZipLookupQuery }
  | { ok: false; message: string };

export function parseZipLookupQuery(url: URL): ZipQueryResult {
  const parsed = queryFields(url, ["zip", "year", "cycle"], true);
  if (!parsed.ok) return parsed;
  if (!parsed.value.zip) return { ok: false, message: "zip is required" };
  const zip = normalizeZip(parsed.value.zip);
  if (!zip) return { ok: false, message: "zip must be a 5-digit ZIP code" };
  const year = queryYear(parsed.value, "year");
  if (!year.ok) return year;
  if (year.value == null) return { ok: false, message: "year is required" };
  return { ok: true, query: { zip, year: year.value } };
}
