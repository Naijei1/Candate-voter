import { NextResponse, type NextRequest } from "next/server";
import { stateFromParam, stateConfig, statePath } from "@/lib/states";

const SECTIONS = new Set(["races", "delegation", "incoming", "local", "news"]);

export function GET(request: NextRequest): NextResponse {
  const params = request.nextUrl.searchParams;
  const code = stateFromParam(params.get("state"));
  const to = params.get("to") ?? "";
  const url = request.nextUrl.clone();
  url.search = "";
  const kentuckyPages: Record<string, string> = { races: "/races", delegation: "/officeholders", incoming: "/officeholders", local: "/local", news: "/news" };
  if (code === "KY" && SECTIONS.has(to)) {
    url.pathname = kentuckyPages[to] as string;
    url.hash = to === "incoming" ? "incoming" : "";
    return NextResponse.redirect(url, 303);
  }
  url.pathname = code ? statePath(stateConfig(code)) : "/states";
  url.hash = code && SECTIONS.has(to) ? to : "";
  return NextResponse.redirect(url, 303);
}
