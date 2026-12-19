import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { originFromRequest } from "@/lib/api/public-origin";
import { cognitoSettings } from "@/lib/auth/cognito";
import { followReturnPath } from "@/lib/auth/return-path";
import { withBasePath } from "@/lib/base-path";
import { setSessionCookies } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<Response> {
  const origin = originFromRequest(request);
  const settings = cognitoSettings();
  const domain = process.env.COGNITO_DOMAIN?.trim().replace(/^https:\/\//, "") ?? "";
  const query = new URL(request.url).searchParams;
  const code = query.get("code");
  const returnTo = followReturnPath(request.cookies.get("candate_oauth_return")?.value);
  const cookiePath = withBasePath("/sign-in/google");
  function redirect(url: URL) {
    const response = NextResponse.redirect(url, 302);
    for (const name of ["candate_oauth_state", "candate_oauth_return"]) {
      response.cookies.set(name, "", { path: cookiePath, maxAge: 0 });
    }
    return response;
  }

  function fail(reason: string) {
    console.error("google sign-in failed:", reason);
    const back = new URL(withBasePath("/sign-in?error=google"), origin);
    if (returnTo) back.searchParams.set("returnTo", returnTo);
    return redirect(back);
  }

  if (!settings || !domain || process.env.COGNITO_GOOGLE !== "true") return fail("not_configured");
  if (query.has("error")) return fail("provider_error");
  if (!code) return fail("missing_code");
  const state = Buffer.from(query.get("state") ?? "");
  const expected = Buffer.from(request.cookies.get("candate_oauth_state")?.value ?? "");
  if (!state.length || state.length !== expected.length || !timingSafeEqual(state, expected)) return fail("invalid_state");
  const redirectUri = `${origin.replace(/\/$/, "")}${cookiePath}`;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: settings.clientId,
    code,
    redirect_uri: redirectUri,
  });
  try {
    const tokenResponse = await fetch(`https://${domain}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!tokenResponse.ok) return fail(`token_exchange_http_${tokenResponse.status}`);
    const payload = (await tokenResponse.json()) as { id_token?: unknown; refresh_token?: unknown };
    if (!payload?.id_token || !payload.refresh_token || typeof payload.id_token !== "string" || typeof payload.refresh_token !== "string") return fail("missing_tokens");
    await setSessionCookies(payload.id_token, payload.refresh_token);
    return redirect(new URL(withBasePath(returnTo ?? "/account"), origin));
  } catch {
    return fail("token_exchange_exception");
  }
}
