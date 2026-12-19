import { CognitoIdentityProviderClient, ConfirmSignUpCommand, InitiateAuthCommand, SignUpCommand } from "@aws-sdk/client-cognito-identity-provider";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { withBasePath } from "./site";
import { cache } from "react";
import { cookies } from "next/headers";
import { enabledStates, statePath } from "./model";
type CognitoSettings = { userPoolId: string; clientId: string; region: string; };

export function cognitoSettings(env: Record<string, string | undefined> = process.env): CognitoSettings | null {
  const userPoolId = env.COGNITO_USER_POOL_ID?.trim() ?? "";
  const clientId = env.COGNITO_CLIENT_ID?.trim() ?? "";
  const region = env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim() || "us-east-1";
  if (!userPoolId || !clientId) return null;
  return { userPoolId, clientId, region };
}
export class InvalidRefreshTokenError extends Error {}

async function cognitoRequest(settings: CognitoSettings, action: string, body: object): Promise<Response> {
  const response = await fetch(`https://cognito-idp.${settings.region}.amazonaws.com/`, {
    method: "POST",
    headers: {
      "X-Amz-Target": `AWSCognitoIdentityProviderService.${action}`,
      "Content-Type": "application/x-amz-json-1.1"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5_000)
  });
  if (!response.ok) {
    if (action === "InitiateAuth" && (await rejectsRefreshToken(response))) {
      throw new InvalidRefreshTokenError("Cognito rejected the refresh token");
    }
    throw new Error(`Cognito ${action} failed (${response.status})`);
  }
  return response;
}

async function rejectsRefreshToken(response: Response): Promise<boolean> {
  if (![400, 401, 403].includes(response.status)) return false;
  const body = (await response.json().catch(() => null)) as {
    __type?: string;
    error?: string;
    message?: string;
    Message?: string;
    error_description?: string;
  } | null;
  const code = body?.__type ?? response.headers.get("x-amzn-errortype");
  if (body?.error === "invalid_grant" || typeof code === "string" && code.split(":")[0].split("#").at(-1) === "NotAuthorizedException") {
    return true;
  }
  const message = body?.message ?? body?.Message ?? body?.error_description;
  return typeof message === "string" && /\b(?:(?:invalid|expired|revoked) refresh token|refresh token (?:is |has (?:been )?)?(?:invalid|expired|revoked))\b/i.test(message);
}

export async function refreshIdToken(settings: CognitoSettings, token: string): Promise<string> {
  const response = await cognitoRequest(settings, "InitiateAuth", {
    AuthFlow: "REFRESH_TOKEN_AUTH",
    ClientId: settings.clientId,
    AuthParameters: { REFRESH_TOKEN: token }
  });
  const result = (await response.json()) as { AuthenticationResult?: { IdToken?: string; }; };
  const idToken = result.AuthenticationResult?.IdToken;
  if (!idToken) throw new Error("Cognito did not return an ID token");
  return idToken;
}

async function revokeRefreshToken(settings: CognitoSettings, token: string): Promise<void> {
  await cognitoRequest(settings, "RevokeToken", { ClientId: settings.clientId, Token: token });
}
export const ID_COOKIE = "candate_id";
export const REFRESH_COOKIE = "candate_refresh";
export const sessionCookie = { httpOnly: true, sameSite: "lax" as const, secure: true, path: "/" };
export const ID_MAX_AGE = 60 * 60;
export const REFRESH_MAX_AGE = 30 * 24 * ID_MAX_AGE;

export function shouldRefresh(idToken: string | undefined, refreshToken: string | undefined, nowSeconds = Date.now() / 1000): boolean {
  if (!refreshToken) return false;
  const payload = idToken?.split(".")[1];
  if (!payload) return true;
  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown; };
    return typeof exp !== "number" || !Number.isFinite(exp) || exp <= nowSeconds + 60;
  } catch {
    return true;
  }
}

export function googleSignInConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return env.COGNITO_GOOGLE === "true" && Boolean(env.COGNITO_DOMAIN?.trim()) && cognitoSettings(env) !== null;
}

export function googleAuthorizeUrl(origin: string, state: string, env: Record<string, string | undefined> = process.env): string | null {
  const settings = cognitoSettings(env);
  const domain = env.COGNITO_DOMAIN?.trim().replace(/^https:\/\//, "") ?? "";
  if (!settings || env.COGNITO_GOOGLE !== "true" || !domain) return null;
  const redirect = `${origin.replace(/\/$/, "")}${withBasePath("/sign-in/google", env)}`;
  const url = new URL(`https://${domain}/oauth2/authorize`);
  url.searchParams.set("identity_provider", "Google");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", settings.clientId);
  url.searchParams.set("redirect_uri", redirect);
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  return url.toString();
}

export function passwordError(password: string): string | null {
  if (password.length < 12) return "Use at least 12 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Use upper case, lower case, and a number.";
  }
  return null;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return null;
  return email;
}
let client: CognitoIdentityProviderClient | null = null;

function cognitoClient(settings: CognitoSettings): CognitoIdentityProviderClient {
  if (!client) client = new CognitoIdentityProviderClient({ region: settings.region });
  return client;
}

export async function signUp(settings: CognitoSettings, email: string, password: string): Promise<void> {
  await cognitoClient(settings).send(new SignUpCommand({
    ClientId: settings.clientId,
    Username: email,
    Password: password,
    UserAttributes: [{ Name: "email", Value: email }]
  }));
}

export async function confirmSignUp(settings: CognitoSettings, email: string, code: string): Promise<void> {
  await cognitoClient(settings).send(new ConfirmSignUpCommand({ ClientId: settings.clientId, Username: email, ConfirmationCode: code }));
}

export async function signIn(settings: CognitoSettings, email: string, password: string): Promise<{
  idToken: string;
  refreshToken: string;
}> {
  const result = await cognitoClient(settings).send(new InitiateAuthCommand({
    AuthFlow: "USER_PASSWORD_AUTH",
    ClientId: settings.clientId,
    AuthParameters: { USERNAME: email, PASSWORD: password }
  }));
  const idToken = result.AuthenticationResult?.IdToken;
  const refreshToken = result.AuthenticationResult?.RefreshToken;
  if (!idToken || !refreshToken) throw new Error("Cognito did not return tokens");
  return { idToken, refreshToken };
}
let verifier: ReturnType<typeof CognitoJwtVerifier.create> | null = null;
export type VerifiedUser = { sub: string; email: string; emailVerified: boolean; groups: string[]; };

async function verifyIdToken(settings: CognitoSettings, token: string): Promise<VerifiedUser | null> {
  if (!verifier) {
    verifier = CognitoJwtVerifier.create({ userPoolId: settings.userPoolId, tokenUse: "id", clientId: settings.clientId });
  }
  try {
    const payload = await verifier.verify(token);
    const email = typeof payload.email === "string" ? payload.email : "";
    if (!payload.sub || !email) return null;
    const groups = payload["cognito:groups"];
    return {
      sub: payload.sub,
      email,
      emailVerified: payload.email_verified === true,
      groups: Array.isArray(groups) ? groups.filter(group => typeof group === "string") : []
    };
  } catch {
    return null;
  }
}

export function cognitoFailure(error: unknown): { status: number; message: string; } {
  const name = error instanceof Error ? error.name : "";
  if (name === "UsernameExistsException") {
    return { status: 409, message: "An account with that email already exists." };
  }
  if (name === "NotAuthorizedException" || name === "UserNotFoundException") {
    return { status: 401, message: "Email or password is incorrect." };
  }
  if (name === "UserNotConfirmedException") {
    return { status: 403, message: "Confirm the code sent to your email." };
  }
  if (name === "CodeMismatchException" || name === "ExpiredCodeException") {
    return { status: 400, message: "That code does not match." };
  }
  if (name === "InvalidPasswordException" || name === "InvalidParameterException") {
    return { status: 400, message: "Use at least 12 characters, with upper case, lower case, and a number." };
  }
  if (name === "LimitExceededException" || name === "TooManyRequestsException") {
    return { status: 429, message: "Too many attempts. Try again later." };
  }
  return { status: 502, message: "Sign-in is unavailable." };
}

export function notConfigured(): Response {
  return Response.json({ ok: false, reason: "not_configured", message: "Sign-in is not set up on this server." }, { status: 503 });
}
export const currentUser = cache(async (): Promise<VerifiedUser | null> => {
  const jar = await cookies();
  const settings = cognitoSettings();
  if (!settings) return null;
  const token = jar.get(ID_COOKIE)?.value;
  if (!token) return null;
  return verifyIdToken(settings, token);
});

export async function setSessionCookies(idToken: string, refreshToken: string): Promise<void> {
  const jar = await cookies();
  jar.set(ID_COOKIE, idToken, { ...sessionCookie, maxAge: ID_MAX_AGE });
  jar.set(REFRESH_COOKIE, refreshToken, { ...sessionCookie, maxAge: REFRESH_MAX_AGE });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(REFRESH_COOKIE)?.value;
  const settings = cognitoSettings();
  try {
    if (token && settings) await revokeRefreshToken(settings, token);
  } catch {
    console.warn("Cognito refresh token revocation failed");
  } finally {
    jar.set(ID_COOKIE, "", { ...sessionCookie, maxAge: 0 });
    jar.set(REFRESH_COOKIE, "", { ...sessionCookie, maxAge: 0 });
  }
}

export function isAdmin(user: { groups?: readonly string[]; } | null): boolean {
  return user?.groups?.includes("admin") ?? false;
}

export async function adminActor(): Promise<{ email: string; sub: string; } | null> {
  const user = await currentUser();
  if (!user || !isAdmin(user)) return null;
  return user;
}
const STATE_PATHS = new Set(enabledStates().map(statePath));

export function followReturnPath(value: unknown): string | null {
  return typeof value === "string" && (STATE_PATHS.has(value) || /^\/(?:races|candidates)\/[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) ? value : null;
}
