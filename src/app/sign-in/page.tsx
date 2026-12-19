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
  return (
    <article className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] page-root page-top [padding-top:var(--page-top)]">
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">Sign in</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">Sign in to get email alerts for the races and candidates you follow. Everything else on THE VOTE works without an account.</p>
      <SignInForm configured={cognitoSettings() !== null} googleUrl={googleUrl} googleError={params.error === "google"} returnTo={returnTo} />
    </article>
  );
}
