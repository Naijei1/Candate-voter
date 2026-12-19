import { PageShell } from "@/components/page/PageShell";
import type { Metadata } from "next";
import { withBasePath } from "@/lib/base-path";
import { followReturnPath } from "@/lib/auth/guards";
import { SignInForm } from "@/components/site/SignInForm";
import { cognitoSettings, googleSignInConfigured } from "@/lib/auth/cognito";

export const metadata: Metadata = { alternates: { canonical: "/sign-in" }, title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string | string[]; returnTo?: string | string[] }> }) {
  const params = await searchParams;
  const returnTo = followReturnPath(params.returnTo);
  const start = withBasePath("/sign-in/google/start");
  const googleUrl = googleSignInConfigured() ? returnTo ? `${start}?returnTo=${encodeURIComponent(returnTo)}` : start : null;
  return (<PageShell as="article" className="page-top [padding-top:var(--page-top)]" title="Sign in" lede={<>Sign in to get email alerts for the races and candidates you follow. Everything else on THE VOTE works without an account.</>}>
      <SignInForm configured={cognitoSettings() !== null} googleUrl={googleUrl} googleError={params.error === "google"} returnTo={returnTo} /></PageShell>);
}
