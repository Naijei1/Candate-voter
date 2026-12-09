import type { Metadata } from "next";
import { headers } from "next/headers";
import { followReturnPath } from "@/lib/auth/return-path";
import { SignInForm } from "@/components/site/SignInForm";
import { cognitoSettings, googleAuthorizeUrl } from "@/lib/auth/cognito";

export const metadata: Metadata = { alternates: { canonical: "/sign-in" }, title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const returnTo = followReturnPath((await searchParams).returnTo);
  const incoming = await headers();
  const proto = incoming.get("x-forwarded-proto") ?? "http";
  const host = incoming.get("x-forwarded-host") ?? incoming.get("host") ?? "localhost:3000";
  return (
    <article className="wrap page-root page-top">
      <h1 className="t-h1 pt">Sign in</h1>
      <p className="lede">Sign in to get email alerts for the races and candidates you follow. Everything else on THE VOTE works without an account.</p>
      <SignInForm configured={cognitoSettings() !== null} googleUrl={googleAuthorizeUrl(`${proto}://${host}`, process.env, returnTo)} returnTo={returnTo} />
    </article>
  );
}
