import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { originFromRequest } from "@/lib/api/public-origin";
import { googleAuthorizeUrl, googleSignInConfigured } from "@/lib/auth/cognito";
import { followReturnPath } from "@/lib/auth/return-path";
import { withBasePath } from "@/lib/base-path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request) {
  const origin = originFromRequest(request);
  const returnTo = followReturnPath(new URL(request.url).searchParams.get("returnTo"));
  const state = randomBytes(24).toString("base64url");
  const url = googleSignInConfigured() ? googleAuthorizeUrl(origin, state) : null;
  if (!url) {
    const back = new URL(withBasePath("/sign-in?error=google"), origin);
    if (returnTo) back.searchParams.set("returnTo", returnTo);
    return NextResponse.redirect(back, 302);
  }
  const response = NextResponse.redirect(url, 302);
  const options = {
    path: withBasePath("/sign-in/google"),
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https://") || process.env.NODE_ENV === "production",
    maxAge: 600,
  };
  response.cookies.set("candate_oauth_state", state, options);
  response.cookies.set("candate_oauth_return", returnTo ?? "", { ...options, maxAge: returnTo ? 600 : 0 });
  return response;
}
