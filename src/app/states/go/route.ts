import { NextResponse, type NextRequest } from "next/server";
import { stateFromParam, stateConfig, statePath } from "@/lib/states";

const SECTIONS = new Set(["races", "delegation", "local", "news"]);

/** The no-JavaScript state picker: `?state=CA&to=races` opens `/states/ca#races`. */
export function GET(request: NextRequest): NextResponse {
  const params = request.nextUrl.searchParams;
  const code = stateFromParam(params.get("state"));
  const to = params.get("to") ?? "";
  const url = request.nextUrl.clone();
  url.search = "";
  url.pathname = code ? statePath(stateConfig(code)) : "/states";
  url.hash = code && SECTIONS.has(to) ? to : "";
  return NextResponse.redirect(url, 303);
}
