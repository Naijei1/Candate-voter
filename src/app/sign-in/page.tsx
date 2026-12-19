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
    <article className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px] page-top [padding-top:var(--page-top)]">
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Sign in</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Sign in to get email alerts for the races and candidates you follow. Everything else on THE VOTE works without an account.</p>
      <SignInForm configured={cognitoSettings() !== null} googleUrl={googleUrl} googleError={params.error === "google"} returnTo={returnTo} />
    </article>
  );
}
