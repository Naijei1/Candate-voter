import { NextResponse, type NextRequest } from "next/server";
import { stateFromParam, enabledStates } from "./lib/model";
import { cognitoSettings, InvalidRefreshTokenError, refreshIdToken, ID_COOKIE, ID_MAX_AGE, REFRESH_COOKIE, sessionCookie, shouldRefresh } from "./lib/auth";

import rules from "../data/redirects.json";

const redirects = new Map(rules.map(rule => [rule.path, rule]));
export async function middleware(request: NextRequest) {
  const url = request.nextUrl.clone();
  const path = url.pathname.replace(/\/$/, "");
  if (path === "/ballot" && (url.searchParams.get("county") || url.searchParams.has("change"))) {
    url.pathname = "/states/ky/ballot";
    return NextResponse.redirect(url, 308);
  }
  const local = /^\/states\/([a-z]{2})\/local-governments$/i.exec(path);
  function stateRedirect(code: string | null, section: string) {
    url.pathname = code ? "/states/" + code.toLowerCase() : "/states";
    if (code?.toLowerCase() === "ky" && section === "local") url.searchParams.set("view", "local");
    url.hash = code && /^(races|delegation|incoming|local|news)$/.test(section) ? section : "";
    return NextResponse.redirect(url, 308);
  }
  if (local) return stateRedirect(local[1], "local");
  const rule = redirects.get(path);
  if (rule && (rule.status === 308 || path === url.pathname)) {
    url.pathname = rule.destination;
    if (rule.status === 307) {
      url.search = rule.lane && url.searchParams.get("lane") === "reporting" ? "lane=reporting" : "";
      url.hash = rule.hash ?? "";
    }
    return NextResponse.redirect(url, rule.status);
  }
  if (path === "/states/go") {
    const raw = url.searchParams.get("state");
    const code = raw ? stateFromParam(raw) : null;
    const section = url.searchParams.get("to") ?? "";
    url.search = "";
    if (!code) {
      url.pathname = "/states";
      url.hash = "";
      return NextResponse.redirect(url, 308);
    }
    return stateRedirect(code, section);
  }
  const match = /^\/states\/([^/]+)\/?$/.exec(url.pathname);
  if (match) {
    const raw = decodeSlug(match[1]);
    const slug = raw && aliases.get(stateSlug(raw));
    if (slug && raw !== slug) {
      url.pathname = "/states/" + slug;
      return NextResponse.redirect(url, 308);
    }
  }
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken || !shouldRefresh(request.cookies.get(ID_COOKIE)?.value, refreshToken)) {
    return NextResponse.next();
  }

  const settings = cognitoSettings();
  try {
    if (!settings) throw new Error("Cognito is unavailable");
    const token = await refreshIdToken(settings, refreshToken);
    request.cookies.set(ID_COOKIE, token);
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.cookies.set(ID_COOKIE, token, { ...sessionCookie, maxAge: ID_MAX_AGE });
    return response;
  } catch (error) {
    const names = error instanceof InvalidRefreshTokenError ? [ID_COOKIE, REFRESH_COOKIE] : [ID_COOKIE];
    for (const name of names) request.cookies.delete(name);
    const response = NextResponse.next({ request: { headers: request.headers } });
    for (const name of names) {
      response.cookies.set(name, "", { ...sessionCookie, maxAge: 0 });
    }
    return response;
  }
}

const stateSlug = (name: string) => name.toLowerCase().replaceAll(" ", "-");
function decodeSlug(value: string) {
  try { return decodeURIComponent(value); } catch { return null; }
}
const aliases = new Map(enabledStates().flatMap(({ name, slug }) => [[slug, slug], [stateSlug(name), slug]] as const));

export const config = {
  matcher: [
    "/admin", "/media", "/measures", "/history", "/polls", "/ballot", "/states/:state", "/states/:state/local-governments",
    "/map",
    "/updates",
    "/finance/example",
    {
      source: "/((?!_next/|api/auth/|sign-in/google|.*\\.[^/]+$).*)",
      has: [{ type: "cookie", key: "candate_refresh" }],
    },
  ],
};
