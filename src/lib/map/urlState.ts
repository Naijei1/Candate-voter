import { seatCounts } from "../region";
export function knownCode(code: string) {
  return /^[A-Z]{2}$/.test(code) && Object.hasOwn(seatCounts, code);
}
export function readStateParam(search: string) {
  const code = new URLSearchParams(search).get("state")?.toUpperCase() ?? "";
  return knownCode(code) ? code : null;
}
export function writeStateParam(code: string | null, district?: string | null) {
  const url = new URL(location.href);
  if (code === null) url.searchParams.delete("state");
  else if (knownCode(code)) url.searchParams.set("state", code);
  else return;
  if (district === null) url.searchParams.delete("district");
  else if (district) url.searchParams.set("district", district);
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}
